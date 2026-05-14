/**
 * Phase 2 PR 7 — FHIR `MedicationDispense` mirror.
 *
 * Subscribes to the `order.paid` outbox event. For every order
 * item that represents an actually-handed-over medication, mirrors
 * it into HAPI FHIR as a `MedicationDispense` resource.
 *
 * Design choices (locked in via the user's PR 7 design Q&A)
 * ---------------------------------------------------------
 *
 *   1. Resource grain: ONE MedicationDispense per dispensed
 *      `pharmacy_order_item`. The idempotency key is
 *      `pharmacy_order_item.id`, stored in `fhir_resource_links`.
 *      Rationale: most FHIR-correct (each handed-over medication
 *      is a distinct dispense event).
 *
 *   2. Inclusion filter: ONLY emit MDs for items with
 *        - status === 'dispensed', AND
 *        - quantity > 0
 *      (i.e. NOT 'unavailable', NOT 'deferred', NOT zero-quantity).
 *      Rationale: MedicationDispense should only represent medication
 *      actually dispensed to the patient.
 *
 *   3. Graceful missing-mapping policy. The handler walks four
 *      prerequisite mappings; each missing one downgrades the
 *      result rather than throwing (which would loop forever in
 *      the outbox publisher):
 *
 *        Patient FHIR id missing      -> warn, return success
 *                                        for the WHOLE event (no
 *                                        retry). A subject-less
 *                                        MedicationDispense is not
 *                                        valid FHIR; we'd rather
 *                                        log the gap than emit
 *                                        garbage.
 *        Pharmacy Organization FHIR
 *        id missing                   -> warn, return success for
 *                                        the WHOLE event. The
 *                                        performer.actor reference
 *                                        is required (one performer
 *                                        with cardinality 1..*).
 *        MedicationRequest FHIR id
 *        for the prescription missing -> warn at the per-line
 *                                        level, emit MD WITHOUT
 *                                        `authorizingPrescription`.
 *                                        Optional in FHIR R4.
 *        Pharmacist Practitioner FHIR
 *        id missing (or no
 *        membership / no user mapping
 *        in the chain)                -> warn at the per-line
 *                                        level, emit MD with
 *                                        Organization-only performer.
 *                                        Practitioner is an OPTIONAL
 *                                        SECOND performer (cardinality
 *                                        of performer is 1..*).
 *
 *   4. Failure granularity: ALL-OR-NOTHING per outbox event. If
 *      ANY per-line FHIR call throws (network, 5xx, timeout), the
 *      handler rethrows. The outbox publisher retries the whole
 *      event with exponential backoff. Already-mirrored lines hit
 *      the PUT path (via fhir_resource_links lookup) so retries
 *      are idempotent. After 12 retries the publisher parks the
 *      event in dead_letter for manual inspection.
 *
 * What this does NOT do (out of scope, on the roadmap)
 * ----------------------------------------------------
 *   - Bootstrap missing Patient / Practitioner / Organization
 *     mappings (deferred to a dedicated "FHIR bootstrap" PR).
 *   - Mirror refunds / reversals.
 *   - MedicationDispense.status values other than 'completed'.
 *   - Substitution coding (we set isGenericSubstitution as a tag
 *     in payload metadata only; not yet on the FHIR resource).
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
import {
  type MembershipUserLookup,
  membershipUserLookup,
} from "../repositories/membershipUserLookup.ts";
import type {
  PharmacyOrder,
  PharmacyOrderItem,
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
 * Minimal contract the handler needs from the FHIR HTTP client.
 * Mirrors `fhirMirrorHandler.FhirCreateUpdateClient` so test
 * fakes can satisfy both shapes from one stub.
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
 * Order-side repo contract the handler depends on. Tests pass a
 * fake; production wires the real `PharmacyOrderRepository`.
 */
export interface PharmacyOrderLookup {
  findById(id: string): Promise<PharmacyOrder | null>;
  listItems(orderId: string): Promise<PharmacyOrderItem[]>;
}

/**
 * Prescription-side lookup for medication code + system per
 * prescription line. The order item itself only stores the
 * `dispensedMedicationCode` string (no system); we re-hydrate
 * the system from the prescription's PrescriptionItem so the
 * FHIR `medicationCodeableConcept.coding` is well-formed.
 */
export interface PrescriptionItemLookup {
  listItems(prescriptionId: string): Promise<PrescriptionItem[]>;
}

export interface FhirMedicationDispenseHandlerOptions {
  fhirClient?: FhirCreateUpdateClient;
  orderRepository?: PharmacyOrderLookup;
  prescriptionRepository?: PrescriptionItemLookup;
  membershipLookup?: MembershipUserLookup;
  getFhirId?: typeof getFhirIdForMediloopResource;
  saveLink?: typeof saveFhirResourceLink;
  /**
   * Whether FHIR is enabled at all. Defaults to reading
   * `loadFhirConfig().enabled` lazily on each call so the env can
   * flip without restarting the process. Tests pass a fixed bool.
   */
  isEnabled?: () => boolean;
}

export function createFhirMedicationDispenseHandler(
  options: FhirMedicationDispenseHandlerOptions = {},
): OutboxEventHandler {
  const orderRepo = options.orderRepository ?? new PharmacyOrderRepository();
  const rxRepo = options.prescriptionRepository ?? new PrescriptionRepository();
  const memberships = options.membershipLookup ?? membershipUserLookup;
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
          "[FHIR dispense] FHIR disabled (FHIR_ENABLED!=true); skipping",
          { eventId: record.id, aggregateId: record.aggregateId },
        );
        return;
      }

      const orderId = record.aggregateId;
      const order = await orderRepo.findById(orderId);
      if (!order) {
        // Order vanished — refunded + hard-deleted, or never existed.
        // Unrecoverable for the mirror; throwing would loop forever.
        console.warn(
          "[FHIR dispense] Order no longer exists; dropping event",
          { eventId: record.id, orderId },
        );
        return;
      }

      // ---------- Patient FHIR id (REQUIRED) ----------
      const patientFhirId = await getFhirId({
        mediloopResourceType: "patient",
        mediloopResourceId: order.patientId,
        fhirResourceType: "Patient",
      });
      if (!patientFhirId) {
        console.warn(
          "[FHIR dispense] No FHIR Patient mapping for this order's patient — skipping whole event (no retry).",
          { eventId: record.id, orderId, patientId: order.patientId },
        );
        return;
      }

      // ---------- Pharmacy Organization FHIR id (REQUIRED) ----------
      const pharmacyOrgFhirId = await getFhirId({
        mediloopResourceType: "tenant",
        mediloopResourceId: order.pharmacyTenantId,
        fhirResourceType: "Organization",
      });
      if (!pharmacyOrgFhirId) {
        console.warn(
          "[FHIR dispense] No FHIR Organization mapping for this order's pharmacy — skipping whole event (no retry).",
          {
            eventId: record.id,
            orderId,
            pharmacyTenantId: order.pharmacyTenantId,
          },
        );
        return;
      }

      // ---------- MedicationRequest FHIR id (OPTIONAL) ----------
      // Missing -> warn once, emit each MD without the link.
      const medicationRequestFhirId = await getFhirId({
        mediloopResourceType: "prescription",
        mediloopResourceId: order.prescriptionId,
        fhirResourceType: "MedicationRequest",
      });
      if (!medicationRequestFhirId) {
        console.warn(
          "[FHIR dispense] No FHIR MedicationRequest mapping for the parent prescription; emitting MedicationDispense without authorizingPrescription.",
          {
            eventId: record.id,
            orderId,
            prescriptionId: order.prescriptionId,
          },
        );
      }

      // ---------- Pharmacist Practitioner FHIR id (OPTIONAL) ----------
      // Chain: order.assembledByMembershipId -> user_tenants.user_id
      //        -> fhir_resource_links Practitioner.
      // Missing at ANY step -> warn once, emit MD with
      // Organization-only performer.
      let pharmacistPractitionerFhirId: string | undefined;
      const membershipId = order.assembledByMembershipId ??
        order.lockedByMembershipId ?? order.createdByMembershipId;
      if (!membershipId) {
        console.warn(
          "[FHIR dispense] Order has no pharmacist membership id; emitting MDs with Organization-only performer.",
          { eventId: record.id, orderId },
        );
      } else {
        const userId = await memberships.findUserIdForMembership(membershipId);
        if (!userId) {
          console.warn(
            "[FHIR dispense] Pharmacist membership has no user_id (revoked / missing); emitting MDs with Organization-only performer.",
            { eventId: record.id, orderId, membershipId },
          );
        } else {
          const practFhirId = await getFhirId({
            mediloopResourceType: "user",
            mediloopResourceId: userId,
            fhirResourceType: "Practitioner",
          });
          if (!practFhirId) {
            console.warn(
              "[FHIR dispense] No FHIR Practitioner mapping for pharmacist user; emitting MDs with Organization-only performer.",
              { eventId: record.id, orderId, userId },
            );
          } else {
            pharmacistPractitionerFhirId = practFhirId;
          }
        }
      }

      // ---------- Load items + prescription items in parallel ----------
      const [items, rxItems] = await Promise.all([
        orderRepo.listItems(orderId),
        rxRepo.listItems(order.prescriptionId),
      ]);

      // Index rx items so we can pull `medicationCodeSystem` per line.
      // The order item only stores `dispensedMedicationCode` (no
      // system); the system lives on the prescription side. For a
      // generic substitution the prescription-item code differs
      // from the dispensed code, but they share the same
      // `medicationCodeSystem` (Mediloop only supports one system
      // per prescription line today). Pulling from the prescription
      // item is correct for both exact and generic.
      const rxItemById = new Map<string, PrescriptionItem>();
      for (const rxItem of rxItems) rxItemById.set(rxItem.id, rxItem);

      // ---------- Per-line mirror ----------
      // Per Choice 4.A: throw on the first transport error so the
      // outbox retries the whole event. Already-mirrored lines hit
      // PUT via fhir_resource_links and stay idempotent.
      let createdCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;
      const client = options.fhirClient ?? createFhirClient();
      const whenHandedOver = order.paidAt ?? new Date().toISOString();

      for (const item of items) {
        if (!shouldMirror(item)) {
          skippedCount++;
          continue;
        }

        const rxItem = rxItemById.get(item.prescriptionItemId);
        const codeSystem = rxItem?.medicationCodeSystem;
        const unit = rxItem?.unit;

        const fhirResource = toFhirMedicationDispense({
          id: item.id,
          tenantId: order.pharmacyTenantId,
          patientFhirId,
          pharmacyOrganizationFhirId: pharmacyOrgFhirId,
          practitionerFhirId: pharmacistPractitionerFhirId,
          medicationRequestFhirId: medicationRequestFhirId ?? undefined,
          medicationName: item.dispensedMedicationName,
          medicationCode: codeSystem
            ? { system: codeSystem, code: item.dispensedMedicationCode }
            : undefined,
          quantity: item.quantity,
          quantityUnit: unit ?? undefined,
          whenHandedOver,
        });

        const existingFhirId = await getFhirId({
          mediloopResourceType: "pharmacy_order_item",
          mediloopResourceId: item.id,
          fhirResourceType: "MedicationDispense",
        });

        let result: FhirResource;
        try {
          if (existingFhirId) {
            result = await client.update(
              "MedicationDispense",
              existingFhirId,
              fhirResource,
            );
            updatedCount++;
          } else {
            result = await client.create("MedicationDispense", fhirResource);
            createdCount++;
          }
        } catch (err) {
          if (err instanceof FhirClientError && isClientFatal(err.status)) {
            // Non-retryable 4xx. The outbox publisher will still
            // retry until dead_letter, but we log loudly so ops can
            // notice the resource is permanently broken.
            console.error(
              "[FHIR dispense] Non-retryable FHIR error on per-line POST/PUT; outbox will dead-letter after retry budget.",
              {
                eventId: record.id,
                orderId,
                pharmacyOrderItemId: item.id,
                status: err.status,
                message: err.message,
              },
            );
          }
          throw err;
        }

        if (!result || typeof result.id !== "string") {
          throw new Error(
            "[FHIR dispense] FHIR server did not return a resource id",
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

      console.info(
        "[FHIR dispense] Mirrored order.paid -> MedicationDispense(s)",
        {
          eventId: record.id,
          orderId,
          created: createdCount,
          updated: updatedCount,
          skipped: skippedCount,
          itemsTotal: items.length,
        },
      );
    },
  };
}

/**
 * Inclusion filter — see Choice 2.A.
 *
 *   - status must be `dispensed` (covers exact + generic where the
 *     basket actually handed over goods)
 *   - quantity must be > 0 (defence in depth — `dispensed` should
 *     never carry zero qty, but if it does, skip rather than emit
 *     a degenerate MD)
 *
 * `unavailable` and `deferred` are filtered out via the status
 * check: those statuses correspond to fulfilment kinds where
 * NOTHING was actually handed to the patient.
 */
function shouldMirror(item: PharmacyOrderItem): boolean {
  return item.status === "dispensed" && item.quantity > 0;
}

/**
 * 4xx codes we treat as "the request is broken, no retry will help".
 * `429` and `408` are deliberately omitted — those are retryable.
 *
 * `undefined` (no HTTP status at all — e.g. a connection reset or
 * abort) is treated as **non-fatal** and will be retried.
 *
 * Mirrors `fhirMirrorHandler.isClientFatal` deliberately — keeping
 * the two handlers in sync makes ops behaviour predictable.
 */
function isClientFatal(status: number | undefined): boolean {
  if (status === undefined) return false;
  if (status < 400 || status >= 500) return false;
  if (status === 408 || status === 429) return false;
  return true;
}
