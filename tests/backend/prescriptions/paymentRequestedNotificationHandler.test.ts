/**
 * Phase 2 PR 6a — payment outbox handler: in-app + email (no SMS).
 */

import {
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";
import { createPaymentRequestedNotificationHandler } from "../../../backend/modules/prescriptions/eventHandlers/paymentRequestedNotificationHandler.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PATIENT_ID = "77777777-7777-4777-8777-777777777777";

interface NotificationCall {
  userId: string;
  payload: {
    title: string;
    body: string;
    priority?: string;
    category?: string;
    data?: Record<string, unknown>;
  };
}

interface EmailCall {
  email: string;
  checkoutUrl: string;
  orderId: string;
  amountLabel: string | null;
  isRenewal: boolean;
}

function makeMocks(): {
  send: (userId: string, payload: NotificationCall["payload"]) => Promise<{ success: boolean }>;
  sendEmail: (params: EmailCall) => Promise<boolean>;
  notificationCalls: NotificationCall[];
  emailCalls: EmailCall[];
} {
  const notificationCalls: NotificationCall[] = [];
  const emailCalls: EmailCall[] = [];
  return {
    notificationCalls,
    emailCalls,
    send: async (userId, payload) => {
      notificationCalls.push({ userId, payload });
      return { success: true };
    },
    sendEmail: async (params) => {
      emailCalls.push(params);
      return true;
    },
  };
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
      patientId: PATIENT_ID,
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

function stubPatientEmail(originalQuery: typeof postgresService.query) {
  postgresService.query = async (sql: string, params?: unknown[]) => {
    if (sql.includes("SELECT email FROM auth.users")) {
      return { rows: [{ email: "patient@example.com" }] };
    }
    return originalQuery(sql, params);
  };
}

Deno.test({
  ...testOpts,
  name: "handle() — in-app notification and email",
  async fn() {
    const mocks = makeMocks();
    const originalQuery = postgresService.query.bind(postgresService);
    stubPatientEmail(originalQuery);

    try {
      const handler = createPaymentRequestedNotificationHandler({
        // deno-lint-ignore no-explicit-any
        send: mocks.send as any,
        sendEmail: mocks.sendEmail,
      });
      await handler.handle(makeRecord());

      assertStrictEquals(mocks.notificationCalls.length, 1);
      assertStrictEquals(mocks.notificationCalls[0].userId, PATIENT_ID);
      assertStrictEquals(
        mocks.notificationCalls[0].payload.title,
        "Payment requested for your prescription",
      );
      assertEquals(
        mocks.notificationCalls[0].payload.data?.checkoutUrl,
        "https://stripe.test/cs_test_111",
      );

      assertStrictEquals(mocks.emailCalls.length, 1);
      assertStrictEquals(mocks.emailCalls[0].email, "patient@example.com");
      assertStrictEquals(mocks.emailCalls[0].checkoutUrl, "https://stripe.test/cs_test_111");
    } finally {
      postgresService.query = originalQuery;
    }
  },
});

Deno.test({
  ...testOpts,
  name: "handle() — in-app only when patient has no email",
  async fn() {
    const mocks = makeMocks();
    const originalQuery = postgresService.query.bind(postgresService);
    postgresService.query = async (sql: string, params?: unknown[]) => {
      if (sql.includes("SELECT email FROM auth.users")) {
        return { rows: [{ email: "" }] };
      }
      return originalQuery(sql, params);
    };

    try {
      const handler = createPaymentRequestedNotificationHandler({
        // deno-lint-ignore no-explicit-any
        send: mocks.send as any,
        sendEmail: mocks.sendEmail,
      });
      await handler.handle(makeRecord());

      assertStrictEquals(mocks.notificationCalls.length, 1);
      assertStrictEquals(mocks.emailCalls.length, 0);
    } finally {
      postgresService.query = originalQuery;
    }
  },
});

Deno.test({
  ...testOpts,
  name: "handle() — missing checkoutUrl throws before any send",
  async fn() {
    const mocks = makeMocks();
    const handler = createPaymentRequestedNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: mocks.send as any,
      sendEmail: mocks.sendEmail,
    });
    await assertRejects(
      () =>
        handler.handle(
          makeRecord({ payload: { patientId: PATIENT_ID, orderId: "o" } }),
        ),
      Error,
      "missing checkoutUrl",
    );
    assertStrictEquals(mocks.notificationCalls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "handle() — notification queue failure throws for outbox retry",
  async fn() {
    const mocks = makeMocks();
    const originalQuery = postgresService.query.bind(postgresService);
    stubPatientEmail(originalQuery);

    try {
      const handler = createPaymentRequestedNotificationHandler({
        send: async (userId, payload) => {
          mocks.notificationCalls.push({ userId, payload });
          return { success: false, error: "redis unavailable" };
        },
        sendEmail: mocks.sendEmail,
      });

      await assertRejects(
        () => handler.handle(makeRecord()),
        Error,
        "notification queue failed",
      );
      assertStrictEquals(mocks.notificationCalls.length, 1);
      assertStrictEquals(mocks.emailCalls.length, 0);
    } finally {
      postgresService.query = originalQuery;
    }
  },
});
