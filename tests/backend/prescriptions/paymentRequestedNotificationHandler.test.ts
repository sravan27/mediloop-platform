/**
 * Phase 2 PR 6a — outbox notification handler tests.
 *
 * The handler subscribes to:
 *   - order.payment_requested
 *   - order.payment_session_renewed
 *
 * and calls a (mockable) `sendNotification(userId, payload)`. We
 * verify:
 *   - supports() returns true only for the two relevant event types
 *   - happy-path push for `order.payment_requested` carries title,
 *     body (with formatted amount), priority, and the full data
 *     bag (orderId, checkoutUrl, outboxEventId, etc.)
 *   - happy-path push for `order.payment_session_renewed` uses the
 *     "Updated payment link…" copy
 *   - missing patientId / orderId / checkoutUrl throws (publisher
 *     will surface as a permanent failure / retry depending on
 *     OutboxPublisher policy; we just need the throw)
 *   - amount string defaults to "your medications" when missing
 */

import {
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createPaymentRequestedNotificationHandler } from "../../../backend/modules/prescriptions/eventHandlers/paymentRequestedNotificationHandler.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

interface NotificationCall {
  userId: string;
  payload: {
    title: string;
    body: string;
    priority?: string;
    data?: Record<string, unknown>;
  };
}
function makeSend(): {
  send: (
    userId: string,
    payload: NotificationCall["payload"],
  ) => Promise<{ success: boolean }>;
  calls: NotificationCall[];
} {
  const calls: NotificationCall[] = [];
  const send = (
    userId: string,
    payload: NotificationCall["payload"],
  ) => {
    calls.push({ userId, payload });
    return Promise.resolve({ success: true });
  };
  return { send: send as unknown as NotificationCall["payload"] extends infer P
    ? (userId: string, payload: P) => Promise<{ success: boolean }>
    : never, calls };
}

function makeRecord(
  overrides: Partial<OutboxRecord> = {},
): OutboxRecord {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    eventType: "order.payment_requested",
    aggregateType: "prescription",
    aggregateId: "22222222-2222-4222-8222-222222222222",
    tenantId: "33333333-3333-4333-8333-333333333333",
    payload: {
      prescriptionId: "22222222-2222-4222-8222-222222222222",
      orderId: "44444444-4444-4444-8444-444444444444",
      paymentRecordId: "55555555-5555-4555-8555-555555555555",
      pharmacyTenantId: "66666666-6666-4666-8666-666666666666",
      patientId: "77777777-7777-4777-8777-777777777777",
      amount: 42.5,
      currencyCode: "EUR",
      checkoutUrl: "https://stripe.test/cs_test_111",
      provider: "stripe",
      expiresAt: "2026-05-14T13:00:00.000Z",
    },
    metadata: {},
    correlationId: "req-abc",
    status: "pending",
    retryCount: 0,
    nextAttemptAt: "2026-05-14T01:00:00.000Z",
    lastError: null,
    createdAt: "2026-05-14T01:00:00.000Z",
    publishedAt: null,
    ...overrides,
  };
}

Deno.test({
  ...testOpts,
  name:
    "supports() — true for payment_requested and payment_session_renewed, false otherwise",
  fn() {
    const { send } = makeSend();
    const handler = createPaymentRequestedNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    assertStrictEquals(
      handler.supports(makeRecord({ eventType: "order.payment_requested" })),
      true,
    );
    assertStrictEquals(
      handler.supports(
        makeRecord({ eventType: "order.payment_session_renewed" }),
      ),
      true,
    );
    assertStrictEquals(
      handler.supports(makeRecord({ eventType: "prescription.draft_created" })),
      false,
    );
    assertStrictEquals(
      handler.supports(makeRecord({ eventType: "pharmacy.order_assembled" })),
      false,
    );
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle() payment_requested — sends notification with 'Payment requested…' title and amount-formatted body",
  async fn() {
    const { send, calls } = makeSend();
    const handler = createPaymentRequestedNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    await handler.handle(makeRecord());

    assertStrictEquals(calls.length, 1);
    assertStrictEquals(
      calls[0].userId,
      "77777777-7777-4777-8777-777777777777",
    );
    assertStrictEquals(
      calls[0].payload.title,
      "Payment requested for your prescription",
    );
    assertEquals(calls[0].payload.body.includes("42.50 EUR"), true);
    assertEquals(calls[0].payload.body.includes("pharmacist"), true);
    assertStrictEquals(calls[0].payload.priority, "high");

    const data = calls[0].payload.data as Record<string, unknown>;
    assertStrictEquals(data.kind, "order.payment_request");
    assertStrictEquals(data.eventType, "order.payment_requested");
    assertStrictEquals(
      data.orderId,
      "44444444-4444-4444-8444-444444444444",
    );
    assertStrictEquals(data.checkoutUrl, "https://stripe.test/cs_test_111");
    assertStrictEquals(data.amount, 42.5);
    assertStrictEquals(data.currencyCode, "EUR");
    assertStrictEquals(
      data.outboxEventId,
      "11111111-1111-4111-8111-111111111111",
    );
    assertStrictEquals(data.correlationId, "req-abc");
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle() payment_session_renewed — uses 'Updated payment link…' title and tap-to-complete body",
  async fn() {
    const { send, calls } = makeSend();
    const handler = createPaymentRequestedNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    await handler.handle(
      makeRecord({ eventType: "order.payment_session_renewed" }),
    );
    assertStrictEquals(
      calls[0].payload.title,
      "Updated payment link for your prescription",
    );
    assertEquals(
      calls[0].payload.body.includes("Tap to complete payment"),
      true,
    );
  },
});

Deno.test({
  ...testOpts,
  name: "handle() — missing patientId throws",
  async fn() {
    const { send } = makeSend();
    const handler = createPaymentRequestedNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    await assertRejects(
      () =>
        handler.handle(
          makeRecord({
            payload: {
              orderId: "x",
              checkoutUrl: "https://x.test",
            },
          }),
        ),
      Error,
      "missing patientId",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "handle() — missing orderId throws",
  async fn() {
    const { send } = makeSend();
    const handler = createPaymentRequestedNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    await assertRejects(
      () =>
        handler.handle(
          makeRecord({
            payload: {
              patientId: "x",
              checkoutUrl: "https://x.test",
            },
          }),
        ),
      Error,
      "missing orderId",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "handle() — missing checkoutUrl throws",
  async fn() {
    const { send } = makeSend();
    const handler = createPaymentRequestedNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    await assertRejects(
      () =>
        handler.handle(
          makeRecord({ payload: { patientId: "x", orderId: "y" } }),
        ),
      Error,
      "missing checkoutUrl",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "handle() — missing amount falls back to 'your medications' phrasing",
  async fn() {
    const { send, calls } = makeSend();
    const handler = createPaymentRequestedNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    await handler.handle(
      makeRecord({
        payload: {
          patientId: "p",
          orderId: "o",
          checkoutUrl: "https://x.test",
        },
      }),
    );
    assertEquals(calls[0].payload.body.includes("your medications"), true);
  },
});

Deno.test({
  ...testOpts,
  name: "handle() — string amount is parsed to a number (pg numeric round-trip)",
  async fn() {
    const { send, calls } = makeSend();
    const handler = createPaymentRequestedNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    await handler.handle(
      makeRecord({
        payload: {
          patientId: "p",
          orderId: "o",
          checkoutUrl: "https://x.test",
          amount: "3.5",
          currencyCode: "EUR",
        },
      }),
    );
    assertEquals(calls[0].payload.body.includes("3.50 EUR"), true);
    const data = calls[0].payload.data as Record<string, unknown>;
    assertStrictEquals(data.amount, 3.5);
  },
});
