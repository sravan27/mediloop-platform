/**
 * Phase 2 PR 3 — FHIR mirror handler for prescription.draft_created.
 * Phase 2 PR 2 — extended to also mirror `prescription.validated` and
 * `prescription.signed` so the FHIR `MedicationRequest.status` tracks
 * the Mediloop status as it moves through clinical validation and
 * signing.
 *
 * Subscribes to the outbox and projects each prescription state
 * transition into HAPI FHIR as a MedicationRequest resource:
 *
 *   - `prescription.draft_created`  → POST  MedicationRequest (status=draft)
 *   - `prescription.validated`      → PUT   MedicationRequest (status=draft)
 *   - `prescription.signed`         → PUT   MedicationRequest (status=active)
 *
 * The "is FHIR resource already linked?" lookup naturally promotes a PUT
 * when a resource exists, so the same handler works for every event in
 * the table above. The status field on the outgoing resource always
 * comes from `PRESCRIPTION_STATUS_TO_FHIR[rx.status]` — the *current*
 * row, not the event payload — so even if events arrive out of order
 * the FHIR side eventually converges on the right state.
 *
 * ## Why the outbox owns retry
 *
 * If HAPI is down, slow, or returns a 5xx, the handler throws. The
 * outbox publisher catches that, marks the event `failed` with an
 * incremented retry_count, and reschedules `next_attempt_at` with
 * exponential backoff (30s × 2^n, capped at 1h). After 12 retries the
 * event is parked in `dead_letter` for manual inspection. **No business
 * data is lost** — the prescription row already committed in its own
 * transaction.
 *
 * ## "Expected" non-errors
 *
 * Some prerequisites can't reasonably be auto-bootstrapped in this PR:
 *   - The patient might not yet have a FHIR `Patient` resource.
 *   - The prescriber might not yet have a FHIR `Practitioner` resource.
 *
 * Rather than retry forever or fail loudly, we log a warning and mark
 * the event as published (handled). A future PR will add a "bootstrap
 * Patient/Practitioner on demand" pre-handler. This keeps the outbox
 * clean and surfaces the gap as observable warnings during dev.
 *
 * ## What "is the prescription still draft?" guard does
 *
 * If the prescription was cancelled between draft creation and our
 * handler running (e.g. a `PATCH /:id` with `cancellationReason` while
 * the outbox was backed up), we still mirror it — the FHIR resource
 * gets `status: 'cancelled'` instead of `'draft'`. That preserves audit
 * trail in the external system.
 */

import { loadFhirConfig, createFhirClient } from "../../fhir/fhir.config.ts";
import { FhirClientError } from "../../fhir/fhir.errors.ts";
import {
  getFhirIdForMediloopResource,
  saveFhirResourceLink,
} from "../../fhir/fhir.resourceLinks.ts";
import {
  type MedicationRequestStatus,
  toFhirMedicationRequest,
} from "../../fhir/resources/medication-request.mapper.ts";
import type { FhirResource } from "../../fhir/fhir.types.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import type { Prescription } from "../types/index.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

/**
 * Minimal contract the handler needs from a FHIR client. Lets tests
 * supply a fake without standing up a real HTTP transport.
 *
 * Kept deliberately non-generic and `FhirResource`-typed so the real
 * `FhirClient` (which is generic over `<T extends FhirResource>`) is
 * trivially assignable to this interface — TypeScript can pick a single
 * call signature without union-of-generics gymnastics. If a future
 * handler needs a tighter return type, it can narrow with a type guard
 * after the call rather than reintroducing a generic here.
 */
export interface FhirCreateUpdateClient {
  create(resourceType: string, resource: FhirResource): Promise<FhirResource>;
  update(
    resourceType: string,
    id: string,
    resource: FhirResource,
  ): Promise<FhirResource>;
}

/**
 * Minimal contract for the repo lookups. Default is the real repository.
 */
export interface PrescriptionLookup {
  findById(id: string): Promise<Prescription | null>;
}

export interface FhirMirrorHandlerOptions {
  /**
   * Override the FHIR client. Defaults to `createFhirClient()`, lazy —
   * only resolved on the first event so a publisher can be wired in
   * main.ts without forcing FHIR_ENABLED=true at boot time.
   */
  fhirClient?: FhirCreateUpdateClient;
  prescriptionRepository?: PrescriptionLookup;
  /**
   * Look up Mediloop -> FHIR resource mapping (Patient / Practitioner).
   * Tests can stub to return canned IDs.
   */
  getFhirId?: typeof getFhirIdForMediloopResource;
  saveLink?: typeof saveFhirResourceLink;
  /**
   * Whether FHIR is enabled at all. Defaults to reading
   * `loadFhirConfig().enabled` lazily on each call so the env can flip
   * without restarting the process.
   */
  isEnabled?: () => boolean;
}

const PRESCRIPTION_STATUS_TO_FHIR: Record<string, MedicationRequestStatus> = {
  draft: "draft",
  clinically_validated: "draft",
  signed: "active",
  official_submission_pending: "active",
  officially_submitted: "active",
  sent_to_patient: "active",
  sent_to_pharmacy: "active",
  partially_fulfilled: "active",
  fulfilled: "completed",
  cancelled: "cancelled",
  expired: "stopped",
  official_submission_failed: "draft",
};

export function createFhirMirrorHandler(
  options: FhirMirrorHandlerOptions = {},
): OutboxEventHandler {
  const repo = options.prescriptionRepository ?? new PrescriptionRepository();
  const getFhirId = options.getFhirId ?? getFhirIdForMediloopResource;
  const saveLink = options.saveLink ?? saveFhirResourceLink;
  const isEnabled = options.isEnabled ??
    (() => loadFhirConfig().enabled);

  return {
    name: "fhir.medication-request-mirror",

    supports(record: OutboxRecord): boolean {
      return (
        record.eventType === "prescription.draft_created" ||
        record.eventType === "prescription.validated" ||
        record.eventType === "prescription.signed"
      );
    },

    async handle(record: OutboxRecord): Promise<void> {
      if (!isEnabled()) {
        console.info(
          "[FHIR mirror] FHIR disabled (FHIR_ENABLED!=true); skipping",
          { eventId: record.id, aggregateId: record.aggregateId },
        );
        return;
      }

      const prescriptionId = record.aggregateId;
      const rx = await repo.findById(prescriptionId);
      if (!rx) {
        // The prescription disappeared. This is unrecoverable for the
        // mirror; throwing would loop forever. Log + return success so
        // the outbox stops trying.
        console.warn(
          "[FHIR mirror] Prescription no longer exists; dropping event",
          { eventId: record.id, prescriptionId },
        );
        return;
      }

      // Prerequisites: patient & practitioner must already exist in FHIR.
      // We do NOT auto-create them in this PR — that's tracked separately.
      const patientFhirId = await getFhirId({
        mediloopResourceType: "patient",
        mediloopResourceId: rx.patientId,
        fhirResourceType: "Patient",
      });
      if (!patientFhirId) {
        console.warn(
          "[FHIR mirror] No FHIR Patient mapping for this prescription's patient — skipping (no retry).",
          { eventId: record.id, prescriptionId, patientId: rx.patientId },
        );
        return;
      }

      const practitionerFhirId = await getFhirId({
        mediloopResourceType: "user",
        mediloopResourceId: rx.prescriberUserId,
        fhirResourceType: "Practitioner",
      });
      if (!practitionerFhirId) {
        console.warn(
          "[FHIR mirror] No FHIR Practitioner mapping for this prescription's prescriber — skipping (no retry).",
          {
            eventId: record.id,
            prescriptionId,
            prescriberUserId: rx.prescriberUserId,
          },
        );
        return;
      }

      // Map the (potentially stale) prescription status into FHIR.
      const fhirStatus = PRESCRIPTION_STATUS_TO_FHIR[rx.status] ?? "draft";

      const fhirResource = toFhirMedicationRequest({
        id: rx.id,
        tenantId: rx.professionalTenantId,
        patientFhirId,
        practitionerFhirId,
        medicationName: rx.clinicalContext ?? `Prescription ${rx.id}`,
        dosageText: rx.clinicalContext ?? "(see line items)",
        authoredOn: rx.createdAt,
        status: fhirStatus,
      });

      // Idempotency: if we've mirrored before, PUT instead of POST so
      // retries don't create duplicate resources in HAPI.
      const existingFhirId = await getFhirId({
        mediloopResourceType: "prescription",
        mediloopResourceId: rx.id,
        fhirResourceType: "MedicationRequest",
      });

      const client = options.fhirClient ?? createFhirClient();
      let result: FhirResource;
      try {
        if (existingFhirId) {
          result = await client.update(
            "MedicationRequest",
            existingFhirId,
            fhirResource,
          );
        } else {
          result = await client.create("MedicationRequest", fhirResource);
        }
      } catch (err) {
        // Network / 5xx / consent-denied: rethrow so outbox retries.
        // We special-case 4xx that aren't retryable so we don't hammer
        // HAPI with a request it will never accept (e.g. 400 malformed
        // resource — that's a code bug we want surfaced).
        if (err instanceof FhirClientError && isClientFatal(err.status)) {
          console.error(
            "[FHIR mirror] Non-retryable FHIR error; will mark event dead_letter via repeat failures",
            { eventId: record.id, status: err.status, message: err.message },
          );
        }
        throw err;
      }

      if (!result || typeof result.id !== "string") {
        throw new Error(
          "[FHIR mirror] FHIR server did not return a resource id",
        );
      }

      await saveLink({
        tenantId: rx.professionalTenantId,
        mediloopResourceType: "prescription",
        mediloopResourceId: rx.id,
        fhirResourceType: "MedicationRequest",
        fhirResourceId: result.id,
        fhirVersion: "R4",
      });

      console.info(
        "[FHIR mirror] Mirrored prescription to FHIR MedicationRequest",
        {
          eventId: record.id,
          prescriptionId,
          fhirResourceId: result.id,
          mode: existingFhirId ? "update" : "create",
        },
      );
    },
  };
}

/**
 * 4xx codes we treat as "the request is broken, no retry will help".
 * `429` and `408` are deliberately omitted — those are retryable.
 *
 * `undefined` (no HTTP status at all — e.g. a connection reset or
 * abort) is treated as **non-fatal** and will be retried. We never
 * dead-letter on the basis of an absent status.
 */
function isClientFatal(status: number | undefined): boolean {
  if (status === undefined) return false;
  if (status < 400 || status >= 500) return false;
  if (status === 408 || status === 429) return false;
  return true;
}
