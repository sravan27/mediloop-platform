/**
 * Phase 2 PR 7 — FHIR `MedicationDispense` mirror.
 *
 * Subscribes to `order.paid` and projects each paid
 * `pharmacy_order_item` into HAPI FHIR as a `MedicationDispense`
 * resource. Replaces the PR 6b stub.
 *
 * Design choices (confirmed pre-PR):
 *
 *   1. Grain: ONE MedicationDispense per dispensed
 *      `pharmacy_order_item`. Idempotency key is the order-item id
 *      mapped to a MedicationDispense in `fhir_resource_links`. A
 *      replayed `order.paid` event PUTs the same resources.
 *
 *   2. Skip set: lines with `status IN ('unavailable', 'deferred',
 *      'cancelled')` and lines with `quantity <= 0`. Only
 *      `dispensed` and `substituted` (kind=generic) lines are
 *      mirrored — semantically those are the medications actually
 *      handed to the patient.
 *
 *   3. Missing-mapping policy:
 *        - Patient mapping missing                    -> warn + return
 *          (handler resolves; outbox marks event published; no retry).
 *        - Pharmacy Organization (tenant) missing     -> warn + return.
 *        - MedicationRequest (prescription) missing   -> emit MD WITHOUT
 *          `authorizingPrescription` + warn. Still useful audit.
 *        - Practitioner (prescriber) missing          -> emit MD WITHOUT
 *          the Practitioner performer entry + warn. Pharmacy Org is
 *          still on the resource so the dispense is auditable.
 *
 *   4. Failure granularity: all-or-nothing per event. The first
 *      per-line transport error (network / 5xx / 408 / 429) is
 *      rethrown so the outbox retries the WHOLE event. Already-
 *      mirrored lines re-hit PUT on retry (idempotent via
 *      fhir_resource_links). Non-retryable 4xx is logged and
 *      rethrown so repeated failures eventually dead-letter via
 *      the outbox publisher's retry counter.
 *
 *   5. Payment success never breaks: the order.paid event is
 *      ALREADY committed to the outbox by the webhook handler.
 *      A throw here only schedules a retry on the same row — the
 *      payment record / stock / order state stays consistent.
 *
 * What this handler deliberately does NOT do
 * ------------------------------------------
 *   - Bootstrap Patient / Practitioner / Organization. Out of
 *     scope, same as the MedicationRequest mirror.
 *   - Handle refunds / cancellations / reversals. A future PR
 *     will mirror those as a `MedicationDispense` with status
 *     `entered-in-error` or a separate cancellation flow.
 *   - Mirror refill events.
 */

import { createFhirClient, loadFhirConfig } from "../../fhir/fhir.config.ts";
import { FhirClientError } from "../../fhir/fhir.errors.ts";
import {
  getFhirIdForMediloopResource,
  saveFhirResourceLink,
} from "../../fhir/fhir.resourceLinks.ts";
import { toFhirMedicationDispense } from "../../fhir/resources/medication-dispense.mapper.ts";
import type { FhirResource } from "../../fhir/fhir.types.ts";
import { PharmacyOrderRepository } from "../repositories/pharmacyOrderRepository.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import type {
  PharmacyOrder,
  PharmacyOrderItem,
  Prescription,
  PrescriptionItem,
} from "../types/index.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "order.paid",
]);

/**
 * Order-item statuses that are eligible for a MedicationDispense.
 * These are the two statuses that mean "we handed this medication
 * over to the patient":
 *   - `dispensed`   — kind=exact at basket time, paid through
 *   - `substituted` — kind=generic at basket time, paid through
 *
 * Everything else (unavailable / deferred / cancelled / selected /
 * ordered_from_supplier) is NOT a dispense and never produces a MD.
 */
const DISPENSE_ELIGIBLE_STATUSES: ReadonlySet<string> = new Set([
  "dispensed",
  "substituted",
]);

/**
 * Minimal FHIR client surface we need. Same shape as the MR mirror
 * handler — kept here as a separate interface so the two handlers
 * can evolve independently without sharing imports.
 */
export interface FhirCreateUpdateClient {
  create(resourceType: string, resource: FhirResource): Promise<FhirResource>;
  update(
    resourceType: string,
    id: string,
    resource: FhirResource,
  ): Promise<FhirResource>;
}

export interface PharmacyOrderLookup {
  findById(orderId: string): Promise<PharmacyOrder | null>;
  listItems(orderId: string): Promise<PharmacyOrderItem[]>;
}

export interface PrescriptionLookupForDispense {
  findById(prescriptionId: string): Promise<Prescription | null>;
  listItems(prescriptionId: string): Promise<PrescriptionItem[]>;
}

export interface FhirMedicationDispenseHandlerOptions {
  fhirClient?: FhirCreateUpdateClient;
  pharmacyOrderRepository?: PharmacyOrderLookup;
  prescriptionRepository?: PrescriptionLookupForDispense;
  getFhirId?: typeof getFhirIdForMediloopResource;
  saveLink?: typeof saveFhirResourceLink;
  /**
   * Override the "is FHIR enabled?" gate (default reads
   * `loadFhirConfig().enabled` lazily on each call so the env can
   * flip without restarting the process).
   */
  isEnabled?: () => boolean;
}

export function createFhirMedicationDispenseHandler(
  options: FhirMedicationDispenseHandlerOptions = {},
): OutboxEventHandler {
  const orderRepo = options.pharmacyOrderRepository ??
    new PharmacyOrderRepository();
  const prescriptionRepo = options.prescriptionRepository ??
    new PrescriptionRepository();
  const getFhirId = options.getFhirId ?? getFhirIdForMediloopResource;
  const saveLink = options.saveLink ?? saveFhirResourceLink;
  const isEnabled = options.isEnabled ?? (() => loadFhirConfig().enabled);

  return {
    name: "fhir.medication-dispense-mirror",

    supports(record: OutboxRecord): boolean {
      return RELEVANT_EVENT_TYPES.has(record.eventType);
    },

    async handle(record: OutboxRecord): Promise<void> {
      if (!isEnabled()) {
        console.info(
          "[FHIR dispense mirror] FHIR disabled; skipping",
          { eventId: record.id, aggregateId: record.aggregateId },
        );
        return;
      }

      // ---------- Load the order + its items -----------
      const orderId = record.aggregateId;
      const order = await orderRepo.findById(orderId);
      if (!order) {
        // Order vanished. Unrecoverable for the mirror; log and
        // return success so the outbox stops retrying. The
        // verbatim event payload remains on the outbox row for
        // forensics.
        console.warn(
          "[FHIR dispense mirror] Order no longer exists; dropping event",
          { eventId: record.id, orderId },
        );
        return;
      }

      const items = await orderRepo.listItems(orderId);
      const dispensableItems = items.filter(isDispensable);
      if (dispensableItems.length === 0) {
        // Every line was unavailable/deferred or zero-qty. Nothing
        // to mirror; treat as success.
        console.info(
          "[FHIR dispense mirror] No dispensable lines on this order; nothing to mirror",
          { eventId: record.id, orderId },
        );
        return;
      }

      // ---------- Resolve required prerequisite mappings ----------
      // Patient FHIR id is REQUIRED on a MedicationDispense. No
      // Patient mapping -> warn + return (graceful per design
      // choice 3).
      const patientFhirId = await getFhirId({
        mediloopResourceType: "patient",
        mediloopResourceId: order.patientId,
        fhirResourceType: "Patient",
      });
      if (!patientFhirId) {
        console.warn(
          "[FHIR dispense mirror] No FHIR Patient mapping for this order's patient — skipping (no retry).",
          { eventId: record.id, orderId, patientId: order.patientId },
        );
        return;
      }

      // Pharmacy Organization is REQUIRED. Missing -> warn + return.
      const pharmacyOrgFhirId = await getFhirId({
        mediloopResourceType: "tenant",
        mediloopResourceId: order.pharmacyTenantId,
        fhirResourceType: "Organization",
      });
      if (!pharmacyOrgFhirId) {
        console.warn(
          "[FHIR dispense mirror] No FHIR Organization mapping for this order's pharmacy — skipping (no retry).",
          {
            eventId: record.id,
            orderId,
            pharmacyTenantId: order.pharmacyTenantId,
          },
        );
        return;
      }

      // ---------- Resolve OPTIONAL prerequisite mappings ----------
      // MedicationRequest mapping: when present we link
      // `authorizingPrescription`, when absent we still emit the
      // MD without the link and warn.
      const medicationRequestFhirId = await getFhirId({
        mediloopResourceType: "prescription",
        mediloopResourceId: order.prescriptionId,
        fhirResourceType: "MedicationRequest",
      });
      if (!medicationRequestFhirId) {
        console.warn(
          "[FHIR dispense mirror] No MedicationRequest mapping — emitting MedicationDispense without authorizingPrescription",
          {
            eventId: record.id,
            orderId,
            prescriptionId: order.prescriptionId,
          },
        );
      }

      // Practitioner: look up the prescription's prescriber, then
      // map to a Practitioner FHIR id. Missing -> emit MD without
      // the Practitioner performer + warn.
      const prescription = await prescriptionRepo.findById(
        order.prescriptionId,
      );
      let practitionerFhirId: string | null = null;
      if (prescription) {
        practitionerFhirId = await getFhirId({
          mediloopResourceType: "user",
          mediloopResourceId: prescription.prescriberUserId,
          fhirResourceType: "Practitioner",
        });
        if (!practitionerFhirId) {
          console.warn(
            "[FHIR dispense mirror] No Practitioner mapping for prescriber — emitting MD without Practitioner performer",
            {
              eventId: record.id,
              orderId,
              prescriberUserId: prescription.prescriberUserId,
            },
          );
        }
      } else {
        console.warn(
          "[FHIR dispense mirror] Source prescription not found — emitting MDs without Practitioner performer or coded medication",
          { eventId: record.id, orderId, prescriptionId: order.prescriptionId },
        );
      }

      // Prescription items keyed by id — used to recover the
      // `medicationCodeSystem` and the original prescribed
      // medication code for the coded `medicationCodeableConcept`.
      const prescriptionItemsById = new Map<string, PrescriptionItem>();
      if (prescription) {
        const prescItems = await prescriptionRepo.listItems(prescription.id);
        for (const pi of prescItems) prescriptionItemsById.set(pi.id, pi);
      }

      // ---------- Mirror each dispensable line ----------
      const client = options.fhirClient ?? createFhirClient();
      const whenHandedOver = order.paidAt ?? new Date().toISOString();

      // Per design choice 4 (all-or-nothing per event), we let
      // the FIRST transport error propagate. Lines completed before
      // the throw have already written their fhir_resource_links
      // row, so the next retry PUTs them.
      for (const item of dispensableItems) {
        await mirrorOneItem({
          item,
          order,
          patientFhirId,
          pharmacyOrgFhirId,
          medicationRequestFhirId: medicationRequestFhirId ?? undefined,
          practitionerFhirId: practitionerFhirId ?? undefined,
          prescriptionItem: prescriptionItemsById.get(item.prescriptionItemId) ??
            null,
          whenHandedOver,
          client,
          getFhirId,
          saveLink,
          eventId: record.id,
        });
      }

      console.info(
        "[FHIR dispense mirror] Mirrored order.paid to FHIR MedicationDispense resources",
        {
          eventId: record.id,
          orderId,
          itemCount: dispensableItems.length,
        },
      );
    },
  };
}

// ---------------------------------------------------------------------------
// Per-item mirror — extracted for readability + testability
// ---------------------------------------------------------------------------

interface MirrorOneItemParams {
  item: PharmacyOrderItem;
  order: PharmacyOrder;
  patientFhirId: string;
  pharmacyOrgFhirId: string;
  medicationRequestFhirId: string | undefined;
  practitionerFhirId: string | undefined;
  prescriptionItem: PrescriptionItem | null;
  whenHandedOver: string;
  client: FhirCreateUpdateClient;
  getFhirId: typeof getFhirIdForMediloopResource;
  saveLink: typeof saveFhirResourceLink;
  eventId: string;
}

async function mirrorOneItem(params: MirrorOneItemParams): Promise<void> {
  const {
    item,
    order,
    patientFhirId,
    pharmacyOrgFhirId,
    medicationRequestFhirId,
    practitionerFhirId,
    prescriptionItem,
    whenHandedOver,
    client,
    getFhirId,
    saveLink,
    eventId,
  } = params;

  // Look up the existing MD FHIR id for THIS order-item, if any.
  const existingFhirId = await getFhirId({
    mediloopResourceType: "pharmacy_order_item",
    mediloopResourceId: item.id,
    fhirResourceType: "MedicationDispense",
  });

  // Build the resource. Generic substitution still emits a MD —
  // the medication name on the dispense is what was ACTUALLY
  // handed over (`dispensedMedicationName`), which may differ
  // from the prescribed name. That's the FHIR-correct behaviour:
  // MedicationDispense records the dispensed medication, not the
  // prescribed one.
  const resource = toFhirMedicationDispense({
    id: item.id,
    tenantId: order.pharmacyTenantId,
    patientFhirId,
    pharmacyOrganizationFhirId: pharmacyOrgFhirId,
    practitionerFhirId,
    medicationRequestFhirId,
    medicationName: item.dispensedMedicationName,
    medicationCode: prescriptionItem
      ? {
        // Coded representation comes from the prescription's
        // `medicationCodeSystem`. The pharmacy_order_item stores
        // only the dispensed CODE (string), so for full coding
        // fidelity we pair the dispensed code with the
        // prescription's code SYSTEM. For generic substitution
        // the dispensed code differs from the prescribed code
        // but the system is the same registry.
        system: prescriptionItem.medicationCodeSystem,
        code: item.dispensedMedicationCode,
      }
      : undefined,
    quantity: item.quantity,
    whenHandedOver,
  });

  // POST first time, PUT every replay. The throw on transport
  // errors bubbles out to the outbox publisher unchanged.
  let result: FhirResource;
  try {
    if (existingFhirId) {
      result = await client.update(
        "MedicationDispense",
        existingFhirId,
        resource as FhirResource,
      );
    } else {
      result = await client.create("MedicationDispense", resource as FhirResource);
    }
  } catch (err) {
    if (err instanceof FhirClientError && isClientFatal(err.status)) {
      console.error(
        "[FHIR dispense mirror] Non-retryable FHIR error; will mark event dead_letter via repeat failures",
        {
          eventId,
          orderId: order.id,
          orderItemId: item.id,
          status: err.status,
          message: err.message,
        },
      );
    }
    throw err;
  }

  if (!result || typeof result.id !== "string") {
    throw new Error(
      "[FHIR dispense mirror] FHIR server did not return a resource id",
    );
  }

  await saveLink({
    tenantId: order.pharmacyTenantId,
    mediloopResourceType: "pharmacy_order_item",
    mediloopResourceId: item.id,
    fhirResourceType: "MedicationDispense",
    fhirResourceId: result.id,
    fhirVersion: "R4",
  });
}

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

/**
 * Inclusion filter for "this order line was actually dispensed".
 *
 * Returns true iff the line is in a dispense-eligible status AND
 * has a positive quantity. The status set is the positive form
 * (`dispensed`, `substituted`) rather than the negative
 * "skip unavailable/deferred", because the positive form is
 * unambiguous: any future status that isn't an actual dispense
 * (e.g. a hypothetical `reserved_for_later`) automatically gets
 * skipped without requiring an update here.
 */
export function isDispensable(item: PharmacyOrderItem): boolean {
  if (!(item.quantity > 0)) return false;
  return DISPENSE_ELIGIBLE_STATUSES.has(item.status);
}

function isClientFatal(status: number | undefined): boolean {
  if (status === undefined) return false;
  if (status < 400 || status >= 500) return false;
  if (status === 408 || status === 429) return false;
  return true;
}
