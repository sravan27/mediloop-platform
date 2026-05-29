/**
 * Unit tests — PharmacyShortageTransferService (PR3).
 */

import {
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacyShortageTransferService } from "../../../backend/modules/prescriptions/services/pharmacyShortageTransferService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type { PharmacyShortageNotification } from "../../../backend/modules/prescriptions/types/pharmacyShortageNotification.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const NOTIF_ID = "44444444-4444-4444-8444-444444444444";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_PATIENT = "33333333-3333-4333-8333-333333333333";
const SOURCE_PHARMACY = "66666666-6666-4666-8666-666666666666";
const TARGET_PHARMACY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RX_ID = "11111111-1111-4111-8111-111111111111";
const ORDER_ID = "55555555-5555-4555-8555-555555555555";
const ITEM_ID = "deadbeef-dead-4dea-8dea-deaddeaddead";
const TRANSFER_ID = "88888888-8888-4888-8888-888888888888";
const INBOX_ID = "99999999-9999-4999-8999-999999999999";

const PATIENT: PrescriptionActor = {
  userId: PATIENT_ID,
  role: "patient",
  tenantId: "",
  membershipId: "",
};

const TARGET_PHARMACIST: PrescriptionActor = {
  userId: "pharmacist-1",
  role: "pharmacist",
  tenantId: TARGET_PHARMACY,
  membershipId: "mem-1",
};

function acknowledgedNotification(): PharmacyShortageNotification {
  return {
    id: NOTIF_ID,
    pharmacyTenantId: SOURCE_PHARMACY,
    prescriptionId: RX_ID,
    pharmacyOrderId: ORDER_ID,
    pharmacyOrderItemId: null,
    prescriptionItemId: ITEM_ID,
    patientUserId: PATIENT_ID,
    status: "acknowledged",
    reason: "out_of_stock",
    pharmacistMessage: null,
    expectedRestockDate: null,
    patientChoiceRequested: true,
    patientChoice: "request_other_pharmacy",
    sentAt: new Date().toISOString(),
    acknowledgedAt: new Date().toISOString(),
    createdByUserId: "pharmacist",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function buildService(overrides: Record<string, unknown> = {}) {
  const outboxEvents: unknown[] = [];
  const audits: unknown[] = [];

  let transferStatus = "sent_to_target_pharmacy";

  const service = new PharmacyShortageTransferService(
    {
      findById: (id: string) =>
        Promise.resolve(
          id === NOTIF_ID ? acknowledgedNotification() : null,
        ),
    } as never,
    {
      findSelectedByNotification: () =>
        Promise.resolve({
          id: "cand-1",
          shortageNotificationId: NOTIF_ID,
          patientUserId: PATIENT_ID,
          candidatePharmacyTenantId: TARGET_PHARMACY,
          matchType: "all_items_available",
          status: "selected_by_patient",
          distanceKm: 2.5,
          createdAt: new Date().toISOString(),
          selectedAt: new Date().toISOString(),
        }),
    } as never,
    {
      findByNotificationForPatient: () => Promise.resolve(null),
      insertConfirmed: () =>
        Promise.resolve({
          id: TRANSFER_ID,
          shortageNotificationId: NOTIF_ID,
          prescriptionId: RX_ID,
          sourcePharmacyTenantId: SOURCE_PHARMACY,
          targetPharmacyTenantId: TARGET_PHARMACY,
          patientUserId: PATIENT_ID,
          targetInboxId: null,
          status: "sent_to_target_pharmacy",
          transferScope: "remaining_items_only",
          matchType: "all_items_available",
          distanceKm: 2.5,
          patientConfirmedAt: new Date().toISOString(),
          sentToTargetAt: new Date().toISOString(),
          targetResponseAt: null,
          targetRejectionReason: null,
          createdByUserId: PATIENT_ID,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }),
      attachTargetInbox: () =>
        Promise.resolve({
          id: TRANSFER_ID,
          shortageNotificationId: NOTIF_ID,
          prescriptionId: RX_ID,
          sourcePharmacyTenantId: SOURCE_PHARMACY,
          targetPharmacyTenantId: TARGET_PHARMACY,
          patientUserId: PATIENT_ID,
          targetInboxId: INBOX_ID,
          status: "sent_to_target_pharmacy",
          transferScope: "remaining_items_only",
          matchType: "all_items_available",
          distanceKm: 2.5,
          patientConfirmedAt: new Date().toISOString(),
          sentToTargetAt: new Date().toISOString(),
          targetResponseAt: null,
          targetRejectionReason: null,
          createdByUserId: PATIENT_ID,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }),
      findById: (id: string) =>
        Promise.resolve(
          id === TRANSFER_ID
            ? {
              id: TRANSFER_ID,
              shortageNotificationId: NOTIF_ID,
              prescriptionId: RX_ID,
              sourcePharmacyTenantId: SOURCE_PHARMACY,
              targetPharmacyTenantId: TARGET_PHARMACY,
              patientUserId: PATIENT_ID,
              targetInboxId: INBOX_ID,
              status: transferStatus,
              transferScope: "remaining_items_only",
              matchType: "all_items_available",
              distanceKm: 2.5,
              patientConfirmedAt: new Date().toISOString(),
              sentToTargetAt: new Date().toISOString(),
              targetResponseAt: null,
              targetRejectionReason: null,
              createdByUserId: PATIENT_ID,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            }
            : null,
        ),
      listItems: () =>
        Promise.resolve([
          {
            id: "item-row-1",
            transferRequestId: TRANSFER_ID,
            prescriptionItemId: ITEM_ID,
            requestedQuantity: null,
            reason: "out_of_stock",
            createdAt: new Date().toISOString(),
          },
        ]),
      listTargetItemViews: () =>
        Promise.resolve([
          {
            prescriptionItemId: ITEM_ID,
            medicationName: "Paracetamol",
            medicationCode: "3400930000000",
            medicationCodeSystem: "cip13",
            requestedQuantity: null,
            reason: "out_of_stock",
            estimatedAvailability: "in_stock",
          },
        ]),
      updateStatus: (
        _id: string,
        _from: string,
        to: string,
      ) => {
        transferStatus = to;
        return Promise.resolve({
          id: TRANSFER_ID,
          shortageNotificationId: NOTIF_ID,
          prescriptionId: RX_ID,
          sourcePharmacyTenantId: SOURCE_PHARMACY,
          targetPharmacyTenantId: TARGET_PHARMACY,
          patientUserId: PATIENT_ID,
          targetInboxId: INBOX_ID,
          status: to,
          transferScope: "remaining_items_only",
          matchType: "all_items_available",
          distanceKm: 2.5,
          patientConfirmedAt: new Date().toISOString(),
          sentToTargetAt: new Date().toISOString(),
          targetResponseAt: new Date().toISOString(),
          targetRejectionReason: null,
          createdByUserId: PATIENT_ID,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      },
      findTenantDisplayName: () => Promise.resolve("Target Pharmacy"),
      findPatientDisplayName: () => Promise.resolve("Jane Patient"),
    } as never,
    {
      listRemainingItemsForLookup: () =>
        Promise.resolve([
          {
            prescriptionItemId: ITEM_ID,
            medicationCode: "3400930000000",
            medicationCodeSystem: "cip13",
            medicationName: "Paracetamol",
          },
        ]),
    } as never,
    {
      createOrReactivateForShortageTransfer: () =>
        Promise.resolve({
          id: INBOX_ID,
          prescriptionId: RX_ID,
          pharmacyTenantId: TARGET_PHARMACY,
          sentByUserId: PATIENT_ID,
          routedByMembershipId: null,
          patientId: PATIENT_ID,
          status: "received",
          createdAt: new Date().toISOString(),
          viewedAt: null,
          acceptedAt: null,
          acceptedByMembershipId: null,
          rejectedAt: null,
          rejectedByMembershipId: null,
          rejectionReason: null,
          preparationStartedAt: null,
          preparationStartedByMembershipId: null,
          refillRequestId: null,
          inboxSource: "shortage_transfer",
          shortageTransferRequestId: TRANSFER_ID,
          updatedAt: new Date().toISOString(),
        }),
      markAccepted: () =>
        Promise.resolve({
          id: INBOX_ID,
          prescriptionId: RX_ID,
          pharmacyTenantId: TARGET_PHARMACY,
          sentByUserId: PATIENT_ID,
          routedByMembershipId: null,
          patientId: PATIENT_ID,
          status: "accepted",
          createdAt: new Date().toISOString(),
          viewedAt: null,
          acceptedAt: new Date().toISOString(),
          acceptedByMembershipId: "mem-1",
          rejectedAt: null,
          rejectedByMembershipId: null,
          rejectionReason: null,
          preparationStartedAt: null,
          preparationStartedByMembershipId: null,
          refillRequestId: null,
          inboxSource: "shortage_transfer",
          shortageTransferRequestId: TRANSFER_ID,
          updatedAt: new Date().toISOString(),
        }),
      markRejected: () => Promise.resolve(null),
    } as never,
    {
      findById: () =>
        Promise.resolve({
          id: RX_ID,
          patientId: PATIENT_ID,
        }),
    } as never,
    {
      findById: (id: string) =>
        Promise.resolve(
          id === ORDER_ID ? { id: ORDER_ID, patientId: PATIENT_ID } : null,
        ),
    } as never,
    {
      appendEvent: (event: unknown) => {
        outboxEvents.push(event);
        return Promise.resolve();
      },
    } as never,
    (audit) => {
      audits.push(audit);
      return Promise.resolve();
    },
    async <T>(fn: (runner: QueryRunner) => Promise<T>) => fn({} as QueryRunner),
  );

  return { service, outboxEvents, audits };
}

Deno.test("transfer — cannot create without selected candidate", testOpts, async () => {
  const noCandidateService = new PharmacyShortageTransferService(
    {
      findById: () => Promise.resolve(acknowledgedNotification()),
    } as never,
    { findSelectedByNotification: () => Promise.resolve(null) } as never,
    { findByNotificationForPatient: () => Promise.resolve(null) } as never,
    { listRemainingItemsForLookup: () => Promise.resolve([]) } as never,
    {} as never,
    {} as never,
    {
      findById: () =>
        Promise.resolve({ id: ORDER_ID, patientId: PATIENT_ID }),
    } as never,
    { appendEvent: () => Promise.resolve() } as never,
    () => Promise.resolve(),
    async <T>(fn: (runner: QueryRunner) => Promise<T>) => fn({} as QueryRunner),
  );

  await assertRejects(
    () => noCandidateService.createTransferRequest(PATIENT, NOTIF_ID),
    PrescriptionServiceError,
    "Select a nearby pharmacy",
  );
});

Deno.test("transfer — patient can confirm own selected candidate", testOpts, async () => {
  const { service, outboxEvents } = buildService();

  const result = await service.createTransferRequest(PATIENT, NOTIF_ID);

  assertStrictEquals(result.id, TRANSFER_ID);
  assertEquals(
    outboxEvents.some(
      (e) =>
        (e as { eventType: string }).eventType ===
          "pharmacy.transfer_request.confirmed_by_patient",
    ),
    true,
  );
  assertEquals(
    outboxEvents.some(
      (e) =>
        (e as { eventType: string }).eventType ===
          "pharmacy.transfer_request.sent_to_target_pharmacy",
    ),
    true,
  );
});

Deno.test("transfer — other patient blocked", testOpts, async () => {
  const { service } = buildService();

  await assertRejects(
    () =>
      service.createTransferRequest(
        { ...PATIENT, userId: OTHER_PATIENT },
        NOTIF_ID,
      ),
    PrescriptionServiceError,
    "does not exist",
  );
});

Deno.test("transfer — target pharmacy receives request only after confirmation", testOpts, async () => {
  const { service } = buildService();

  const detail = await service.getForTargetPharmacy(
    TARGET_PHARMACIST,
    TRANSFER_ID,
  );

  assertStrictEquals(detail.transferredItems.length, 1);
  assertStrictEquals(
    detail.transferredItems[0].prescriptionItemId,
    ITEM_ID,
  );
});

Deno.test("transfer — unrelated pharmacy blocked", testOpts, async () => {
  const { service } = buildService();

  await assertRejects(
    () =>
      service.getForTargetPharmacy(
        { ...TARGET_PHARMACIST, tenantId: SOURCE_PHARMACY },
        TRANSFER_ID,
      ),
    PrescriptionServiceError,
    "does not exist",
  );
});

Deno.test("transfer — target accepts transfer", testOpts, async () => {
  const { service, outboxEvents } = buildService();

  const updated = await service.acceptTransfer(TARGET_PHARMACIST, TRANSFER_ID);

  assertStrictEquals(updated.status, "accepted_by_target_pharmacy");
  assertEquals(
    outboxEvents.some(
      (e) =>
        (e as { eventType: string }).eventType ===
          "pharmacy.transfer_request.accepted",
    ),
    true,
  );
});

Deno.test("transfer — target rejects transfer", testOpts, async () => {
  const { service, outboxEvents } = buildService();

  const updated = await service.rejectTransfer(
    TARGET_PHARMACIST,
    TRANSFER_ID,
    "Out of delivery area",
  );

  assertStrictEquals(updated.status, "rejected_by_target_pharmacy");
  assertEquals(
    outboxEvents.some(
      (e) =>
        (e as { eventType: string }).eventType ===
          "pharmacy.transfer_request.rejected",
    ),
    true,
  );
});
