/**
 * Unit tests — PharmacyShortageNotificationService (PR1).
 */

import {
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacyShortageNotificationService } from "../../../backend/modules/prescriptions/services/pharmacyShortageNotificationService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type {
  PharmacyInboxItem,
  PharmacyOrder,
  Prescription,
  PrescriptionItem,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const RX_ID = "11111111-1111-4111-8111-111111111111";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const PHARMACY_TENANT = "66666666-6666-4666-8666-666666666666";
const OTHER_PHARMACY = "77777777-7777-4777-8777-777777777777";
const INBOX_ID = "99999999-9999-4999-8999-999999999999";
const ITEM_ID = "deadbeef-dead-4dea-8dea-deaddeaddead";
const ORDER_ID = "33333333-3333-4333-8333-333333333333";
const NOTIF_ID = "44444444-4444-4444-8444-444444444444";
const PHARMACIST_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const PHARMACIST: PrescriptionActor = {
  userId: PHARMACIST_ID,
  role: "pharmacist",
  tenantId: PHARMACY_TENANT,
  membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
};

const PATIENT: PrescriptionActor = {
  userId: PATIENT_ID,
  role: "patient",
  tenantId: "",
  membershipId: "",
};

function fakeInbox(status: PharmacyInboxItem["status"]): PharmacyInboxItem {
  return {
    id: INBOX_ID,
    prescriptionId: RX_ID,
    pharmacyTenantId: PHARMACY_TENANT,
    sentByUserId: PATIENT_ID,
    routedByMembershipId: null,
    patientId: PATIENT_ID,
    status,
    createdAt: new Date().toISOString(),
    viewedAt: null,
    acceptedAt: new Date().toISOString(),
    acceptedByMembershipId: null,
    rejectedAt: null,
    rejectedByMembershipId: null,
    rejectionReason: null,
    preparationStartedAt: null,
    preparationStartedByMembershipId: null,
    refillRequestId: null,
    inboxSource: "patient_routing",
    shortageTransferRequestId: null,
    updatedAt: new Date().toISOString(),
  };
}

function fakeItem(): PrescriptionItem {
  return {
    id: ITEM_ID,
    prescriptionId: RX_ID,
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP13",
    medicationName: "Paracetamol 500mg",
    activeSubstance: null,
    dosageForm: null,
    strength: null,
    prescribedQuantity: 1,
    unit: "tablet",
    boxSize: null,
    doseAmount: null,
    doseUnit: null,
    frequencyPerDay: null,
    durationDays: null,
    route: null,
    substitutionAllowed: true,
    genericGroupCode: null,
    isControlledOrSecured: false,
    instructions: null,
    structuredDosage: null,
    createdAt: new Date().toISOString(),
  };
}

function fakeRx(): Prescription {
  return {
    id: RX_ID,
    countryCode: "FR",
    patientId: PATIENT_ID,
    animalId: null,
    prescriberUserId: "55555555-5555-4555-8555-555555555555",
    professionalTenantId: "44444444-4444-4444-8444-444444444444",
    createdByMembershipId: null,
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "one_off",
    status: "sent_to_pharmacy",
    secureControlStatus: "not_secure",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    signedAt: new Date().toISOString(),
    validatedAt: null,
    expiresAt: null,
    notes: null,
  } as unknown as Prescription;
}

function buildService(overrides: Record<string, unknown> = {}) {
  const outboxEvents: unknown[] = [];
  const audits: unknown[] = [];
  let insertedNotification: {
    id: string;
    pharmacyTenantId: string;
    prescriptionId: string;
    pharmacyOrderId: string;
    pharmacyOrderItemId: null;
    prescriptionItemId: string;
    patientUserId: string;
    status: "sent" | "acknowledged";
    reason: "under_order";
    pharmacistMessage: string;
    expectedRestockDate: string;
    patientChoiceRequested: boolean;
    patientChoice: string | null;
    sentAt: string;
    acknowledgedAt: string | null;
    createdByUserId: string;
    createdAt: string;
    updatedAt: string;
  } = {
    id: NOTIF_ID,
    pharmacyTenantId: PHARMACY_TENANT,
    prescriptionId: RX_ID,
    pharmacyOrderId: ORDER_ID,
    pharmacyOrderItemId: null,
    prescriptionItemId: ITEM_ID,
    patientUserId: PATIENT_ID,
    status: "sent" as const,
    reason: "under_order" as const,
    pharmacistMessage: "Restock expected soon.",
    expectedRestockDate: "2026-06-15",
    patientChoiceRequested: true,
    patientChoice: null,
    sentAt: new Date().toISOString(),
    acknowledgedAt: null,
    createdByUserId: PHARMACIST_ID,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const service = new PharmacyShortageNotificationService(
    {
      findById: (id: string) =>
        Promise.resolve(
          id === INBOX_ID ? fakeInbox("preparing") : null,
        ),
    } as never,
    {
      findById: () => Promise.resolve(fakeRx()),
      listItems: () => Promise.resolve([fakeItem()]),
    } as never,
    {
      findById: (id: string) =>
        Promise.resolve(
          id === ORDER_ID
            ? ({
              id: ORDER_ID,
              prescriptionId: RX_ID,
              pharmacyTenantId: PHARMACY_TENANT,
              patientId: PATIENT_ID,
              status: "draft",
            } as PharmacyOrder)
            : null,
        ),
      findOpenByPrescriptionAndPharmacy: () =>
        Promise.resolve({
          id: ORDER_ID,
          prescriptionId: RX_ID,
          pharmacyTenantId: PHARMACY_TENANT,
          patientId: PATIENT_ID,
          status: "draft",
        } as PharmacyOrder),
    } as never,
    {
      insertSent: () => Promise.resolve(insertedNotification),
      listByPharmacyPrescription: () => Promise.resolve([insertedNotification]),
      findById: (id: string) =>
        Promise.resolve(id === NOTIF_ID ? insertedNotification : null),
      listPatientViewsByOrderId: () =>
        Promise.resolve([
          {
            ...insertedNotification,
            medicationName: "Paracetamol 500mg",
            medicationCode: "3400930000000",
            medicationCodeSystem: "CIP13",
          },
        ]),
      listPatientViewsByPrescriptionForOpenOrder: () => Promise.resolve([]),
      acknowledgePatientChoice: (
        _id: string,
        _patient: string,
        choice: string,
      ) => {
        insertedNotification = {
          ...insertedNotification,
          status: "acknowledged",
          patientChoice: choice,
          acknowledgedAt: new Date().toISOString(),
        };
        return Promise.resolve(insertedNotification);
      },
    } as never,
    {
      appendEvent: (evt: unknown) => {
        outboxEvents.push(evt);
        return Promise.resolve({ id: "outbox-1" });
      },
    } as never,
    (input: unknown) => {
      audits.push(input);
      return Promise.resolve();
    },
    async <T>(fn: (r: QueryRunner) => Promise<T>) => fn({} as QueryRunner),
  );

  return { service, outboxEvents, audits, ...overrides };
}

async function assertRejectsCode(
  fn: () => Promise<unknown>,
  code: string,
): Promise<void> {
  try {
    await fn();
    throw new Error("expected rejection");
  } catch (err) {
    if (err instanceof PrescriptionServiceError) {
      assertStrictEquals(err.code, code);
      return;
    }
    throw err;
  }
}

Deno.test("createAndSend — pharmacist happy path", testOpts, async () => {
  const { service, outboxEvents, audits } = buildService();
  const result = await service.createAndSend(PHARMACIST, INBOX_ID, {
    prescriptionItemId: ITEM_ID,
    reason: "under_order",
    pharmacistMessage: "Restock expected soon.",
    expectedRestockDate: "2026-06-15",
  });
  assertEquals(result.id, NOTIF_ID);
  assertEquals(outboxEvents.length, 1);
  assertEquals(
    (outboxEvents[0] as { eventType: string }).eventType,
    "pharmacy.shortage_notification.sent",
  );
  assertEquals(audits.length, 1);
});

Deno.test("createAndSend — other pharmacy blocked", testOpts, async () => {
  const otherInbox = new PharmacyShortageNotificationService(
    {
      findById: () => Promise.resolve(fakeInbox("preparing")),
    } as never,
  );
  await assertRejectsCode(
    () =>
      otherInbox.createAndSend(
        { ...PHARMACIST, tenantId: OTHER_PHARMACY },
        INBOX_ID,
        { prescriptionItemId: ITEM_ID, reason: "out_of_stock" },
      ),
    "inbox_not_found",
  );
});

Deno.test("createAndSend — doctor role blocked", testOpts, async () => {
  const { service } = buildService();
  await assertRejectsCode(
    () =>
      service.createAndSend(
        { ...PHARMACIST, role: "doctor" },
        INBOX_ID,
        { prescriptionItemId: ITEM_ID, reason: "out_of_stock" },
      ),
    "role_cannot_access_pharmacy_inbox",
  );
});

Deno.test("listForPatientOrder — patient can view own", testOpts, async () => {
  const { service } = buildService();
  const { items } = await service.listForPatientOrder(PATIENT, ORDER_ID);
  assertEquals(items.length, 1);
  assertEquals(items[0].medicationName, "Paracetamol 500mg");
});

Deno.test("listForPatientOrder — other patient blocked", testOpts, async () => {
  const { service } = buildService();
  await assertRejectsCode(
    () =>
      service.listForPatientOrder(
        { ...PATIENT, userId: "00000000-0000-4000-8000-000000000099" },
        ORDER_ID,
      ),
    "order_not_found",
  );
});

Deno.test("respond — patient wait_for_restock", testOpts, async () => {
  const { service, outboxEvents } = buildService();
  const result = await service.respond(
    PATIENT,
    NOTIF_ID,
    "wait_for_restock",
  );
  assertEquals(result.status, "acknowledged");
  assertEquals(result.patientChoice, "wait_for_restock");
  assertEquals(outboxEvents.length, 1);
  assertEquals(
    (outboxEvents[0] as { eventType: string }).eventType,
    "pharmacy.shortage_notification.acknowledged",
  );
});

Deno.test("respond — request_other_pharmacy stores intent only", testOpts, async () => {
  const { service } = buildService();
  const result = await service.respond(
    PATIENT,
    NOTIF_ID,
    "request_other_pharmacy",
  );
  assertEquals(result.patientChoice, "request_other_pharmacy");
});

Deno.test("respond — accept_generic", testOpts, async () => {
  const { service } = buildService();
  const result = await service.respond(PATIENT, NOTIF_ID, "accept_generic");
  assertEquals(result.patientChoice, "accept_generic");
});

Deno.test("respond — other patient blocked", testOpts, async () => {
  const { service } = buildService();
  await assertRejectsCode(
    () =>
      service.respond(
        { ...PATIENT, userId: "00000000-0000-4000-8000-000000000099" },
        NOTIF_ID,
        "wait_for_restock",
      ),
    "shortage_notification_not_found",
  );
});

Deno.test("outbox handler — sends patient notification, no pharmacy fan-out", testOpts, async () => {
  const { createPharmacyShortageNotificationHandler } = await import(
    "../../../backend/modules/prescriptions/eventHandlers/pharmacyShortageNotificationHandler.ts"
  );
  const sent: unknown[] = [];
  const handler = createPharmacyShortageNotificationHandler({
    send: async (userId, payload) => {
      sent.push({ userId, payload });
      return { success: true, message: "queued" };
    },
  });
  await handler.handle({
    id: "evt-1",
    eventType: "pharmacy.shortage_notification.sent",
    aggregateType: "pharmacy_shortage_notification",
    aggregateId: NOTIF_ID,
    tenantId: PHARMACY_TENANT,
    payload: {
      patientId: PATIENT_ID,
      notificationId: NOTIF_ID,
      prescriptionId: RX_ID,
    },
    metadata: {},
    correlationId: null,
    createdAt: new Date().toISOString(),
    status: "pending",
    retryCount: 0,
    nextAttemptAt: new Date().toISOString(),
    lastError: null,
    publishedAt: null,
  });
  assertEquals(sent.length, 1);
  assertEquals((sent[0] as { userId: string }).userId, PATIENT_ID);
});
