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
import type { NotificationScopeInsert } from "../../../backend/modules/notifications/services/persistNotificationAndPushHelpers.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PATIENT_ID = "77777777-7777-4777-8777-777777777777";

const PH_SCOPE: NotificationScopeInsert = {
  kind: "personal_health",
  scope_tenant_id: "99999999-9999-4999-8999-999999999999",
  scope_membership_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
};

interface PersistCall {
  recipientUserId: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  event_type: string;
  scope: NotificationScopeInsert;
  priority?: string;
}

interface EmailCall {
  email: string;
  checkoutUrl: string;
  orderId: string;
  amountLabel: string | null;
  isRenewal: boolean;
}

function mockPersistResult(id: string | null = "notif-persisted-1") {
  return { id, ws: { success: false, reason: "test" as const } };
}

function makeMocks(): {
  persist: (params: PersistCall) => ReturnType<typeof import("../../../backend/modules/notifications/services/persistNotificationAndPush.ts").persistNotificationAndPush>;
  resolveScope: (patientId: string) => Promise<NotificationScopeInsert | null>;
  sendEmail: (params: EmailCall) => Promise<boolean>;
  persistCalls: PersistCall[];
  emailCalls: EmailCall[];
} {
  const persistCalls: PersistCall[] = [];
  const emailCalls: EmailCall[] = [];
  return {
    persistCalls,
    emailCalls,
    persist: async (params) => {
      persistCalls.push(params);
      return mockPersistResult();
    },
    resolveScope: async () => PH_SCOPE,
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
  name: "handle() — persists in-app notification to personal_health and sends email",
  async fn() {
    const mocks = makeMocks();
    const originalQuery = postgresService.query.bind(postgresService);
    stubPatientEmail(originalQuery);

    try {
      const handler = createPaymentRequestedNotificationHandler({
        persist: mocks.persist,
        resolveScope: mocks.resolveScope,
        sendEmail: mocks.sendEmail,
      });
      await handler.handle(makeRecord());

      assertStrictEquals(mocks.persistCalls.length, 1);
      assertStrictEquals(mocks.persistCalls[0].recipientUserId, PATIENT_ID);
      assertStrictEquals(
        mocks.persistCalls[0].title,
        "Payment requested for your prescription",
      );
      assertEquals(mocks.persistCalls[0].scope, PH_SCOPE);
      assertEquals(
        mocks.persistCalls[0].data.checkoutUrl,
        "https://stripe.test/cs_test_111",
      );
      assertEquals(mocks.persistCalls[0].data.category, "order_payment");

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
        persist: mocks.persist,
        resolveScope: mocks.resolveScope,
        sendEmail: mocks.sendEmail,
      });
      await handler.handle(makeRecord());

      assertStrictEquals(mocks.persistCalls.length, 1);
      assertStrictEquals(mocks.emailCalls.length, 0);
    } finally {
      postgresService.query = originalQuery;
    }
  },
});

Deno.test({
  ...testOpts,
  name: "handle() — missing checkoutUrl throws before any persist",
  async fn() {
    const mocks = makeMocks();
    const handler = createPaymentRequestedNotificationHandler({
      persist: mocks.persist,
      resolveScope: mocks.resolveScope,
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
    assertStrictEquals(mocks.persistCalls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "handle() — missing personal_health scope throws for outbox retry",
  async fn() {
    const mocks = makeMocks();
    const handler = createPaymentRequestedNotificationHandler({
      persist: mocks.persist,
      resolveScope: async () => null,
      sendEmail: mocks.sendEmail,
    });

    await assertRejects(
      () => handler.handle(makeRecord()),
      Error,
      "no personal_health scope",
    );
    assertStrictEquals(mocks.persistCalls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "handle() — persist failure throws for outbox retry",
  async fn() {
    const mocks = makeMocks();
    const originalQuery = postgresService.query.bind(postgresService);
    stubPatientEmail(originalQuery);

    try {
      const handler = createPaymentRequestedNotificationHandler({
        persist: async (params) => {
          mocks.persistCalls.push(params);
          return mockPersistResult(null);
        },
        resolveScope: mocks.resolveScope,
        sendEmail: mocks.sendEmail,
      });

      await assertRejects(
        () => handler.handle(makeRecord()),
        Error,
        "failed to persist in-app notification",
      );
      assertStrictEquals(mocks.persistCalls.length, 1);
      assertStrictEquals(mocks.emailCalls.length, 0);
    } finally {
      postgresService.query = originalQuery;
    }
  },
});

Deno.test({
  ...testOpts,
  name: "handle() — skips duplicate persist when outboxEventId already delivered",
  async fn() {
    const mocks = makeMocks();
    const originalQuery = postgresService.query.bind(postgresService);
    stubPatientEmail(originalQuery);
    postgresService.query = async (sql: string, params?: unknown[]) => {
      if (sql.includes("data->>'outboxEventId'")) {
        return { rows: [{ id: "existing-notif-99" }] };
      }
      if (sql.includes("SELECT email FROM auth.users")) {
        return { rows: [{ email: "patient@example.com" }] };
      }
      return originalQuery(sql, params);
    };

    try {
      const handler = createPaymentRequestedNotificationHandler({
        persist: mocks.persist,
        resolveScope: mocks.resolveScope,
        sendEmail: mocks.sendEmail,
      });
      await handler.handle(makeRecord());

      assertStrictEquals(mocks.persistCalls.length, 0);
      assertStrictEquals(mocks.emailCalls.length, 1);
    } finally {
      postgresService.query = originalQuery;
    }
  },
});

Deno.test({
  ...testOpts,
  name: "handle() — email failure does not fail after in-app persist",
  async fn() {
    const mocks = makeMocks();
    const originalQuery = postgresService.query.bind(postgresService);
    stubPatientEmail(originalQuery);

    try {
      const handler = createPaymentRequestedNotificationHandler({
        persist: mocks.persist,
        resolveScope: mocks.resolveScope,
        sendEmail: async () => false,
      });
      await handler.handle(makeRecord());

      assertStrictEquals(mocks.persistCalls.length, 1);
      assertStrictEquals(mocks.emailCalls.length, 0);
    } finally {
      postgresService.query = originalQuery;
    }
  },
});
