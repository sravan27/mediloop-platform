/**
 * prescriptionLifecycleNotificationHandler tests.
 */

import {
  assert,
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createPrescriptionLifecycleNotificationHandler } from "../../../backend/modules/prescriptions/eventHandlers/prescriptionLifecycleNotificationHandler.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";
import type { DomainEventType } from "../../../backend/modules/prescriptions/types/statuses.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const RX_ID = "11111111-1111-4111-8111-111111111111";
const PHARMACY_TENANT_ID = "33333333-3333-4333-8333-333333333333";
const INBOX_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OUTBOX_ID = "55555555-5555-4555-8555-555555555555";

interface UserCall {
  userId: string;
  payload: { title: string; body: string; data?: Record<string, unknown> };
}

interface TopicCall {
  topic: string;
  payload: { title: string; body: string; data?: Record<string, unknown> };
}

function fakeRecord(
  eventType: string,
  payload: Record<string, unknown>,
  metadata: Record<string, unknown> = {},
): OutboxRecord {
  return {
    id: OUTBOX_ID,
    eventType: eventType as DomainEventType,
    aggregateType: "prescription",
    aggregateId: RX_ID,
    tenantId: "44444444-4444-4444-8444-444444444444",
    payload,
    metadata,
    correlationId: null,
    createdAt: new Date().toISOString(),
    status: "pending",
    retryCount: 0,
    nextAttemptAt: new Date().toISOString(),
    lastError: null,
    publishedAt: null,
  };
}

Deno.test({
  ...testOpts,
  name: "supports — only signed and routed events",
  fn() {
    const handler = createPrescriptionLifecycleNotificationHandler();
    assert(handler.supports(fakeRecord("prescription.signed", {})));
    assert(handler.supports(fakeRecord("prescription.routed_to_pharmacy", {})));
    assert(!handler.supports(fakeRecord("prescription.cancelled", {})));
  },
});

Deno.test({
  ...testOpts,
  name: "prescription.signed — notifies patient with prescription kind",
  async fn() {
    const userCalls: UserCall[] = [];
    const handler = createPrescriptionLifecycleNotificationHandler({
      send: async (userId, payload) => {
        userCalls.push({ userId, payload });
        return { success: true, message: "queued" };
      },
    });

    await handler.handle(
      fakeRecord("prescription.signed", {
        patientId: PATIENT_ID,
        prescriptionId: RX_ID,
        prescriptionType: "secure",
        recurrenceType: "recurring",
      }),
    );

    assertEquals(userCalls.length, 1);
    assertEquals(userCalls[0].userId, PATIENT_ID);
    assertEquals(userCalls[0].payload.title, "New prescription available");
    assert(userCalls[0].payload.body.includes("recurring secured e-prescription"));
    assertEquals(userCalls[0].payload.data?.type, "prescription.signed");
    assertEquals(userCalls[0].payload.data?.prescriptionId, RX_ID);
  },
});

Deno.test({
  ...testOpts,
  name: "prescription.routed_to_pharmacy — notifies patient and pharmacy topic",
  async fn() {
    const userCalls: UserCall[] = [];
    const topicCalls: TopicCall[] = [];
    const handler = createPrescriptionLifecycleNotificationHandler({
      send: async (userId, payload) => {
        userCalls.push({ userId, payload });
        return { success: true, message: "queued" };
      },
      sendToTopic: async (topic, payload) => {
        topicCalls.push({ topic, payload });
        return { success: true, message: "queued" };
      },
    });

    await handler.handle(
      fakeRecord(
        "prescription.routed_to_pharmacy",
        {
          patientId: PATIENT_ID,
          prescriptionId: RX_ID,
          prescriptionType: "normal",
          recurrenceType: "one_off",
          pharmacyTenantId: PHARMACY_TENANT_ID,
          inboxId: INBOX_ID,
        },
        { routedByRole: "doctor" },
      ),
    );

    assertEquals(userCalls.length, 1);
    assertEquals(userCalls[0].payload.title, "Prescription sent to your pharmacy");
    assert(userCalls[0].payload.body.includes("one-off e-prescription"));
    assertEquals(userCalls[0].payload.data?.inboxId, INBOX_ID);

    assertEquals(topicCalls.length, 1);
    assertEquals(topicCalls[0].topic, `pharmacy_id_${PHARMACY_TENANT_ID}`);
    assertEquals(topicCalls[0].payload.data?.recipient, "pharmacy");
    assert(topicCalls[0].payload.body.includes("one-off e-prescription"));
  },
});

Deno.test({
  ...testOpts,
  name: "prescription.routed_to_pharmacy — missing pharmacyTenantId throws",
  async fn() {
    const handler = createPrescriptionLifecycleNotificationHandler({
      send: async () => ({ success: true, message: "queued" }),
    });

    await assertRejects(
      () =>
        handler.handle(
          fakeRecord("prescription.routed_to_pharmacy", {
            patientId: PATIENT_ID,
            prescriptionId: RX_ID,
            inboxId: INBOX_ID,
          }),
        ),
      Error,
      "missing pharmacyTenantId",
    );
  },
});
