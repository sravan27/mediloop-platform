/**
 * Issue #42 — handler integration tests.
 *
 * Each existing outbox notification handler MUST pass a canonical
 * `category` to `send` / `sendToTopic`. The category is what the
 * `notificationService` gate uses to look up
 * `notification_preferences`, so a missing or wrong category here
 * means opt-out + quiet-hours silently stop working.
 *
 * Coverage matrix:
 *   - paymentRequestedNotificationHandler      → data.category=order_payment (persist)
 *   - recurringPlanNotificationHandler         → category=recurring_plan
 *   - refillNotificationHandler                → category=refill
 *     (for every event: reminder_due, request_created, approved,
 *      rejected, sent_to_pharmacy patient AND pharmacy topic)
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createPaymentRequestedNotificationHandler } from "../../../backend/modules/prescriptions/eventHandlers/paymentRequestedNotificationHandler.ts";
import { createRecurringPlanNotificationHandler } from "../../../backend/modules/prescriptions/eventHandlers/recurringPlanNotificationHandler.ts";
import { createRefillNotificationHandler } from "../../../backend/modules/prescriptions/eventHandlers/refillNotificationHandler.ts";
import { createStockNotificationHandler } from "../../../backend/modules/prescriptions/eventHandlers/stockNotificationHandler.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";
import type { DomainEventType } from "../../../backend/modules/prescriptions/types/statuses.ts";

// Loose fake-sender types so the unit tests don't have to mirror the
// full SendResult union the handlers' option types declare.
type FakeSender = (
  userId: string,
  payload: Record<string, unknown>,
) => Promise<{ success: boolean }>;
type FakeTopicSender = (
  topic: string,
  payload: Record<string, unknown>,
) => Promise<{ success: boolean }>;

// deno-lint-ignore no-explicit-any
const fakeSend = (s: FakeSender) => s as any;
// deno-lint-ignore no-explicit-any
const fakeTopic = (s: FakeTopicSender) => s as any;

const PATIENT_ID = "77777777-7777-4777-8777-777777777777";
const PRESCRIBER_ID = "88888888-8888-4888-8888-888888888888";
const PHARMACY_TENANT_ID = "33333333-3333-4333-8333-333333333333";

interface UserCall {
  userId: string;
  payload: Record<string, unknown>;
}
interface TopicCall {
  topic: string;
  payload: Record<string, unknown>;
}

function makeSenders() {
  const userCalls: UserCall[] = [];
  const topicCalls: TopicCall[] = [];
  const send = (userId: string, payload: Record<string, unknown>) => {
    userCalls.push({ userId, payload });
    return Promise.resolve({ success: true });
  };
  const sendToTopic = (topic: string, payload: Record<string, unknown>) => {
    topicCalls.push({ topic, payload });
    return Promise.resolve({ success: true });
  };
  return { send, sendToTopic, userCalls, topicCalls };
}

function baseRecord(
  eventType: DomainEventType,
  payload: Record<string, unknown>,
): OutboxRecord {
  return {
    id: "outbox-1",
    eventType,
    aggregateType: "refill_request",
    aggregateId: "agg-1",
    tenantId: "tenant-1",
    payload,
    metadata: {},
    correlationId: "corr-1",
    status: "pending",
    retryCount: 0,
    nextAttemptAt: "2026-05-14T00:00:00Z",
    lastError: null,
    createdAt: "2026-05-14T00:00:00Z",
    publishedAt: null,
  };
}

// ---------------------------------------------------------------------------
// payment-requested handler → order_payment (persisted in-app payload)
// ---------------------------------------------------------------------------

Deno.test({
  name: "handler: payment-requested persists order_payment payload",
  sanitizeResources: false,
  sanitizeOps: false,
  async fn() {
  const persistCalls: Array<{ data: Record<string, unknown> }> = [];
  const handler = createPaymentRequestedNotificationHandler({
    persist: async (params) => {
      persistCalls.push({ data: params.data });
      return { id: "notif-1", ws: { success: false, reason: "test" as const } };
    },
    resolveScope: async () => ({
      kind: "personal_health",
      scope_tenant_id: "tenant-ph",
      scope_membership_id: "mem-ph",
    }),
    sendEmail: async () => true,
  });
  await handler.handle(
    baseRecord("order.payment_requested", {
      orderId: "order-1",
      patientId: PATIENT_ID,
      checkoutUrl: "https://checkout.example/x",
      amount: 12.5,
      currencyCode: "EUR",
    }),
  );
  assertEquals(persistCalls.length, 1);
  assertEquals(persistCalls[0].data.category, "order_payment");
  assertEquals(persistCalls[0].data.type, "order.payment_request");
  },
});

// ---------------------------------------------------------------------------
// recurring-plan handler → recurring_plan
// ---------------------------------------------------------------------------

Deno.test("handler: recurring-plan emits category=recurring_plan for all 5 events", async () => {
  const events: DomainEventType[] = [
    "recurring_plan.created",
    "recurring_plan.paused",
    "recurring_plan.resumed",
    "recurring_plan.ended",
    "recurring_plan.cancelled",
  ];
  for (const eventType of events) {
    const senders = makeSenders();
    const handler = createRecurringPlanNotificationHandler({
      send: fakeSend(senders.send),
    });
    await handler.handle(
      baseRecord(eventType, {
        recurringPlanId: "plan-1",
        patientId: PATIENT_ID,
        prescriptionId: "rx-1",
      }),
    );
    assertEquals(senders.userCalls.length, 1, `${eventType} → 1 user call`);
    assertEquals(
      senders.userCalls[0].payload.category,
      "recurring_plan",
      `${eventType} → category must be recurring_plan`,
    );
  }
});

// ---------------------------------------------------------------------------
// refill handler → refill (every event, every recipient)
// ---------------------------------------------------------------------------

Deno.test("handler: refill.reminder_due routes refill category to patient + prescriber", async () => {
  const senders = makeSenders();
  const handler = createRefillNotificationHandler({
    send: fakeSend(senders.send),
    sendToTopic: fakeTopic(senders.sendToTopic),
  });
  await handler.handle(
    baseRecord("refill.reminder_due", {
      refillRequestId: "req-1",
      recurringPlanId: "plan-1",
      patientId: PATIENT_ID,
      prescriberUserId: PRESCRIBER_ID,
    }),
  );
  assertEquals(senders.userCalls.length, 2);
  for (const call of senders.userCalls) {
    assertEquals(call.payload.category, "refill");
  }
  // patient first, prescriber second (priority order in handler)
  const recipients = senders.userCalls.map((c) => c.payload.data as Record<string, unknown>)
    .map((d) => d.recipient as string);
  assert(recipients.includes("patient"));
  assert(recipients.includes("prescriber"));
});

Deno.test("handler: refill.approved emits category=refill to patient only", async () => {
  const senders = makeSenders();
  const handler = createRefillNotificationHandler({
    send: fakeSend(senders.send),
    sendToTopic: fakeTopic(senders.sendToTopic),
  });
  await handler.handle(
    baseRecord("refill.approved", {
      refillRequestId: "req-1",
      patientId: PATIENT_ID,
    }),
  );
  assertEquals(senders.userCalls.length, 1);
  assertEquals(senders.userCalls[0].payload.category, "refill");
  assertEquals(senders.topicCalls.length, 0);
});

Deno.test("handler: refill.rejected emits category=refill to patient only", async () => {
  const senders = makeSenders();
  const handler = createRefillNotificationHandler({
    send: fakeSend(senders.send),
    sendToTopic: fakeTopic(senders.sendToTopic),
  });
  await handler.handle(
    baseRecord("refill.rejected", {
      refillRequestId: "req-1",
      patientId: PATIENT_ID,
      rejectionReason: "too soon",
    }),
  );
  assertEquals(senders.userCalls.length, 1);
  assertEquals(senders.userCalls[0].payload.category, "refill");
});

Deno.test("handler: refill.sent_to_pharmacy emits category=refill to patient AND pharmacy topic", async () => {
  const senders = makeSenders();
  const handler = createRefillNotificationHandler({
    send: fakeSend(senders.send),
    sendToTopic: fakeTopic(senders.sendToTopic),
  });
  await handler.handle(
    baseRecord("refill.sent_to_pharmacy", {
      refillRequestId: "req-1",
      patientId: PATIENT_ID,
      pharmacyTenantId: PHARMACY_TENANT_ID,
    }),
  );
  assertEquals(senders.userCalls.length, 1);
  assertEquals(senders.userCalls[0].payload.category, "refill");
  assertEquals(senders.topicCalls.length, 1);
  assertEquals(senders.topicCalls[0].topic, `pharmacy_id_${PHARMACY_TENANT_ID}`);
  assertEquals(senders.topicCalls[0].payload.category, "refill");
});

Deno.test("handler: refill.request_created emits category=refill to patient AND prescriber", async () => {
  const senders = makeSenders();
  const handler = createRefillNotificationHandler({
    send: fakeSend(senders.send),
    sendToTopic: fakeTopic(senders.sendToTopic),
  });
  await handler.handle(
    baseRecord("refill.request_created", {
      refillRequestId: "req-1",
      recurringPlanId: "plan-1",
      patientId: PATIENT_ID,
      prescriberUserId: PRESCRIBER_ID,
    }),
  );
  assertEquals(senders.userCalls.length, 2);
  for (const call of senders.userCalls) {
    assertEquals(call.payload.category, "refill");
  }
});

// ---------------------------------------------------------------------------
// stock handler → pharmacy_stock
// ---------------------------------------------------------------------------

Deno.test("handler: stock.low_stock_detected passes category=pharmacy_stock", async () => {
  const senders = makeSenders();
  const handler = createStockNotificationHandler({
    send: fakeSend(senders.send),
    staffRepo: {
      listActiveStaffForTenant: () =>
        Promise.resolve([
          { userId: PRESCRIBER_ID, role: "pharmacy_owner" },
          { userId: PATIENT_ID, role: "pharmacist" },
        ]),
    } as never,
  });
  await handler.handle(
    baseRecord("stock.low_stock_detected", {
      stockItemId: "stock-1",
      reorderProposalId: "prop-1",
      pharmacyTenantId: PHARMACY_TENANT_ID,
    }),
  );
  assert(senders.userCalls.length >= 1);
  for (const call of senders.userCalls) {
    assertEquals(call.payload.category, "pharmacy_stock");
  }
});

Deno.test("handler: stock.reorder_proposed passes category=pharmacy_stock to owner", async () => {
  const senders = makeSenders();
  const handler = createStockNotificationHandler({
    send: fakeSend(senders.send),
    staffRepo: {
      listActiveStaffForTenant: () =>
        Promise.resolve([{ userId: PRESCRIBER_ID, role: "pharmacy_owner" }]),
    } as never,
  });
  await handler.handle(
    baseRecord("stock.reorder_proposed", {
      stockItemId: "stock-1",
      reorderProposalId: "prop-1",
      pharmacyTenantId: PHARMACY_TENANT_ID,
    }),
  );
  assertEquals(senders.userCalls.length, 1);
  assertEquals(senders.userCalls[0].payload.category, "pharmacy_stock");
});

