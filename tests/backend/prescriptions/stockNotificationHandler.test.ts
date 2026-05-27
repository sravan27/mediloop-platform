/**
 * Stock notification handler tests.
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createStockNotificationHandler } from "../../../backend/modules/prescriptions/eventHandlers/stockNotificationHandler.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";
import type { DomainEventType } from "../../../backend/modules/prescriptions/types/statuses.ts";
import { notificationQueue } from "../../../backend/modules/notifications/queues/notificationQueue.ts";
import {
  resetPreferenceRepositoryForTests,
  sendNotification,
  setPreferenceRepositoryForTests,
} from "../../../backend/modules/notifications/services/notificationService.ts";
import type {
  NotificationPreferenceRepository,
  NotificationPreferenceRow,
} from "../../../backend/modules/notifications/repositories/notificationPreferenceRepository.ts";
function row(
  partial: Partial<NotificationPreferenceRow> & {
    userId: string;
    category: string;
    channel: NotificationPreferenceRow["channel"];
  },
): NotificationPreferenceRow {
  return {
    id: "row-id",
    userId: partial.userId,
    category: partial.category,
    channel: partial.channel,
    isEnabled: partial.isEnabled ?? true,
    muteSensitivePreviews: partial.muteSensitivePreviews ?? true,
    quietHoursStart: partial.quietHoursStart ?? null,
    quietHoursEnd: partial.quietHoursEnd ?? null,
    timezone: partial.timezone ?? null,
    createdAt: partial.createdAt ?? "2025-01-01T00:00:00Z",
    updatedAt: partial.updatedAt ?? "2025-01-01T00:00:00Z",
  };
}

function fakeRepo(
  perUser: Record<string, NotificationPreferenceRow[]>,
): NotificationPreferenceRepository {
  return {
    loadForUser(userId: string) {
      return Promise.resolve(perUser[userId] ?? []);
    },
    loadForUsers(userIds: string[]) {
      const map = new Map<string, NotificationPreferenceRow[]>();
      for (const id of userIds) map.set(id, perUser[id] ?? []);
      return Promise.resolve(map);
    },
    upsert() {
      throw new Error("upsert not implemented in fake");
    },
  } as unknown as NotificationPreferenceRepository;
}

const originalQueueAdd = notificationQueue.add;

function withFakeQueue<T>(fn: (calls: Array<Record<string, unknown>>) => Promise<T>): Promise<T> {
  const calls: Array<Record<string, unknown>> = [];
  notificationQueue.add = ((jobType: string, data: unknown) => {
    calls.push(data as Record<string, unknown>);
    return Promise.resolve({ id: `job-${calls.length}` });
  }) as typeof notificationQueue.add;
  return fn(calls).finally(() => {
    notificationQueue.add = originalQueueAdd;
  });
}

const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const PHARMACIST_ID = "22222222-2222-4222-8222-222222222222";
const PHARMACY_TENANT_ID = "33333333-3333-4333-8333-333333333333";
const STOCK_ITEM_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PROPOSAL_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OUTBOX_ID = "55555555-5555-4555-8555-555555555555";

interface UserCall {
  userId: string;
  payload: {
    title: string;
    body: string;
    category?: string;
    priority?: string;
    data?: Record<string, unknown>;
  };
}

function makeSenders() {
  const userCalls: UserCall[] = [];
  const send = (userId: string, payload: UserCall["payload"]) => {
    userCalls.push({ userId, payload });
    return Promise.resolve({ success: true });
  };
  return {
    send: send as typeof sendNotification,
    userCalls,
  };
}

function makeRecord(eventType: DomainEventType): OutboxRecord {
  return {
    id: OUTBOX_ID,
    eventType,
    aggregateType: "stock_item",
    aggregateId: STOCK_ITEM_ID,
    tenantId: PHARMACY_TENANT_ID,
    payload: {
      stockItemId: STOCK_ITEM_ID,
      reorderProposalId: PROPOSAL_ID,
      pharmacyTenantId: PHARMACY_TENANT_ID,
      medicationName: "Leaked Med Name",
      prescriptionId: "rx-should-not-appear",
    },
    metadata: {},
    correlationId: "corr-1",
    status: "pending",
    retryCount: 0,
    nextAttemptAt: "2026-05-14T00:00:00.000Z",
    lastError: null,
    createdAt: "2026-05-14T00:00:00.000Z",
    publishedAt: null,
  };
}

const FORBIDDEN_IN_COPY = [
  "Leaked Med Name",
  "rx-should-not-appear",
  "prescription",
  "medicationName",
];

function assertNoMedicalLeak(call: UserCall): void {
  const blob = JSON.stringify(call.payload);
  for (const token of FORBIDDEN_IN_COPY) {
    assert(
      !blob.toLowerCase().includes(token.toLowerCase()),
      `leaked "${token}" in notification payload`,
    );
  }
  const data = call.payload.data ?? {};
  assertEquals(data.stockItemId, STOCK_ITEM_ID);
  assertEquals(data.reorderProposalId, PROPOSAL_ID);
  assertEquals(data.pharmacyTenantId, PHARMACY_TENANT_ID);
  assertEquals(data.outboxEventId, OUTBOX_ID);
  assert(!("medicationName" in data));
  assert(!("prescriptionId" in data));
}

const staffRepo = {
  listActiveStaffForTenant: () =>
    Promise.resolve([
      { userId: OWNER_ID, role: "pharmacy_owner" },
      { userId: PHARMACIST_ID, role: "pharmacist" },
    ]),
};

Deno.test("stock handler: low_stock_detected targets owner and pharmacist", async () => {
  const senders = makeSenders();
  const handler = createStockNotificationHandler({
    send: senders.send,
    staffRepo: staffRepo as never,
  });

  await handler.handle(makeRecord("stock.low_stock_detected"));

  assertEquals(senders.userCalls.length, 2);
  const ownerCall = senders.userCalls.find((c) => c.userId === OWNER_ID)!;
  const pharmacistCall = senders.userCalls.find((c) => c.userId === PHARMACIST_ID)!;
  assert(ownerCall);
  assert(pharmacistCall);
  assertEquals(ownerCall.payload.category, "pharmacy_stock");
  assertEquals(pharmacistCall.payload.category, "pharmacy_stock");
  assertEquals(ownerCall.payload.priority, "high");
  assertEquals(pharmacistCall.payload.priority, "default");
  assertEquals(
    (ownerCall.payload.data as Record<string, unknown>).recipientRole,
    "pharmacy_owner",
  );
  assertEquals(
    (pharmacistCall.payload.data as Record<string, unknown>).recipientRole,
    "pharmacist",
  );
  for (const call of senders.userCalls) assertNoMedicalLeak(call);
});

Deno.test("stock handler: reorder_proposed is owner-only actionable", async () => {
  const senders = makeSenders();
  const handler = createStockNotificationHandler({
    send: senders.send,
    staffRepo: staffRepo as never,
  });

  await handler.handle(makeRecord("stock.reorder_proposed"));

  assertEquals(senders.userCalls.length, 1);
  assertEquals(senders.userCalls[0].userId, OWNER_ID);
  assertEquals(senders.userCalls[0].payload.priority, "high");
  assert(
    senders.userCalls[0].payload.body.toLowerCase().includes("review"),
  );
  assertNoMedicalLeak(senders.userCalls[0]);
});

Deno.test("stock handler: supports only stock events", () => {
  const handler = createStockNotificationHandler();
  assert(handler.supports(makeRecord("stock.low_stock_detected")));
  assert(handler.supports(makeRecord("stock.reorder_proposed")));
  assert(!handler.supports({
    ...makeRecord("stock.low_stock_detected"),
    eventType: "refill.approved",
  }));
});

Deno.test("stock handler: preference opt-out skips enqueue", async () => {
  setPreferenceRepositoryForTests(
    fakeRepo({
      [OWNER_ID]: [
        row({
          userId: OWNER_ID,
          category: "pharmacy_stock",
          channel: "all",
          isEnabled: false,
        }),
      ],
      [PHARMACIST_ID]: [],
    }),
  );
  try {
    const result = await sendNotification(
      OWNER_ID,
      {
        category: "pharmacy_stock",
        title: "Low stock alert",
        body: "Generic body",
      },
    );
    assertEquals("skipped" in result && result.skipped, true);
  } finally {
    resetPreferenceRepositoryForTests();
  }
});

Deno.test("stock handler: quiet hours suppress push only for pharmacy_stock", async () => {
  setPreferenceRepositoryForTests(
    fakeRepo({
      [OWNER_ID]: [
        row({
          userId: OWNER_ID,
          category: "pharmacy_stock",
          channel: "push",
          quietHoursStart: "22:00",
          quietHoursEnd: "07:00",
          timezone: "UTC",
        }),
      ],
    }),
  );
  try {
    await withFakeQueue(async (calls) => {
      await sendNotification(
        OWNER_ID,
        { category: "pharmacy_stock", title: "T", body: "B" },
        { fcm: true, websocket: true, database: true },
        { now: new Date("2025-01-01T23:30:00Z") },
      );
      assertEquals(calls.length, 1);
      assertEquals(
        (calls[0].channelsDropped as Record<string, string>).fcm,
        "quiet_hours",
      );
      assertEquals((calls[0].channels as Record<string, boolean>).websocket, true);
    });
  } finally {
    resetPreferenceRepositoryForTests();
  }
});
