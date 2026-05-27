/**
 * Issue #42 — notificationService gate tests.
 *
 * We replace `notificationQueue.add` and `notificationPreferenceRepository`
 * with fakes so the gate logic is exercised in pure isolation —
 * no BullMQ, no Postgres.
 *
 * Coverage:
 *   - Default opt-in: no rows → enqueued with all requested channels.
 *   - Push opt-out: fcm dropped, websocket+database enqueued.
 *   - All channels disabled: no enqueue, response carries
 *     skipped=true and a per-channel `channelsDropped` map.
 *   - Quiet hours suppress push but keep in-app surfaces.
 *   - sendToTopic does NOT touch the preference repo and forwards
 *     category in the queue payload.
 *   - sendToMultipleUsers gates per recipient, builds
 *     `perUserChannels`, and skips users whose every channel is off.
 *   - sendToMultipleUsers short-circuits when every recipient is off.
 *   - scheduleNotification applies the same gate at schedule time.
 */

import {
  assert,
  assertEquals,
  assertFalse,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { notificationQueue } from "../../../backend/modules/notifications/queues/notificationQueue.ts";
import {
  resetPreferenceRepositoryForTests,
  scheduleNotification,
  sendNotification,
  sendToMultipleUsers,
  sendToTopic,
  setPreferenceRepositoryForTests,
} from "../../../backend/modules/notifications/services/notificationService.ts";
import type {
  NotificationPreferenceRepository,
  NotificationPreferenceRow,
} from "../../../backend/modules/notifications/repositories/notificationPreferenceRepository.ts";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const USER_C = "33333333-3333-4333-8333-333333333333";

interface QueueCall {
  jobType: string;
  data: Record<string, unknown>;
}

const originalAdd = notificationQueue.add;
function withFakeQueue<T>(fn: (calls: QueueCall[]) => Promise<T>): Promise<T> {
  const calls: QueueCall[] = [];
  notificationQueue.add = ((jobType: string, data: unknown) => {
    calls.push({ jobType, data: data as Record<string, unknown> });
    return Promise.resolve({ id: `job-${calls.length}` });
  }) as typeof notificationQueue.add;
  return fn(calls).finally(() => {
    notificationQueue.add = originalAdd;
  });
}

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
    deleteRow() {
      return Promise.resolve(false);
    },
  } as unknown as NotificationPreferenceRepository;
}

// ---------------------------------------------------------------------------
// sendNotification — default opt-in
// ---------------------------------------------------------------------------

Deno.test("service: sendNotification with no prefs enqueues full channel set", async () => {
  setPreferenceRepositoryForTests(fakeRepo({}));
  try {
    await withFakeQueue(async (calls) => {
      const result = await sendNotification(USER_A, {
        category: "refill",
        title: "T",
        body: "B",
      });
      assert(result.success);
      assertFalse("skipped" in result && result.skipped === true);
      assertEquals(calls.length, 1);
      assertEquals(calls[0].data.userId, USER_A);
      assertEquals(calls[0].data.category, "refill");
      assertEquals(calls[0].data.channels, {
        fcm: true,
        websocket: true,
        database: true,
      });
    });
  } finally {
    resetPreferenceRepositoryForTests();
  }
});

// ---------------------------------------------------------------------------
// sendNotification — push opt-out trims fcm only
// ---------------------------------------------------------------------------

Deno.test("service: sendNotification with push opt-out drops fcm only", async () => {
  setPreferenceRepositoryForTests(
    fakeRepo({
      [USER_A]: [
        row({
          userId: USER_A,
          category: "refill",
          channel: "push",
          isEnabled: false,
        }),
      ],
    }),
  );
  try {
    await withFakeQueue(async (calls) => {
      await sendNotification(USER_A, {
        category: "refill",
        title: "T",
        body: "B",
      });
      assertEquals(calls.length, 1);
      assertEquals(calls[0].data.channels, { websocket: true, database: true });
      assertEquals(calls[0].data.channelsDropped, { fcm: "opted_out" });
    });
  } finally {
    resetPreferenceRepositoryForTests();
  }
});

// ---------------------------------------------------------------------------
// sendNotification — all channels disabled = skip enqueue
// ---------------------------------------------------------------------------

Deno.test("service: sendNotification with channel='all' opt-out short-circuits", async () => {
  setPreferenceRepositoryForTests(
    fakeRepo({
      [USER_A]: [
        row({
          userId: USER_A,
          category: "refill",
          channel: "all",
          isEnabled: false,
        }),
      ],
    }),
  );
  try {
    await withFakeQueue(async (calls) => {
      const result = await sendNotification(USER_A, {
        category: "refill",
        title: "T",
        body: "B",
      });
      assertEquals(calls.length, 0);
      assert(result.success);
      assert("skipped" in result && result.skipped === true);
      if ("skipped" in result && result.skipped === true) {
        assertEquals(result.reason, "preferences_all_channels_disabled");
        assertEquals(result.channelsDropped, {
          fcm: "opted_out",
          websocket: "opted_out",
          database: "opted_out",
        });
      }
    });
  } finally {
    resetPreferenceRepositoryForTests();
  }
});

// ---------------------------------------------------------------------------
// sendNotification — quiet hours
// ---------------------------------------------------------------------------

Deno.test("service: sendNotification respects quiet hours for push only", async () => {
  setPreferenceRepositoryForTests(
    fakeRepo({
      [USER_A]: [
        row({
          userId: USER_A,
          category: "refill",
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
        USER_A,
        { category: "refill", title: "T", body: "B" },
        { fcm: true, websocket: true, database: true },
        { now: new Date("2025-01-01T23:30:00Z") },
      );
      assertEquals(calls.length, 1);
      assertEquals(calls[0].data.channels, {
        websocket: true,
        database: true,
      });
      assertEquals(calls[0].data.channelsDropped, { fcm: "quiet_hours" });
    });
  } finally {
    resetPreferenceRepositoryForTests();
  }
});

Deno.test("service: sendNotification outside quiet hours leaves push enabled", async () => {
  setPreferenceRepositoryForTests(
    fakeRepo({
      [USER_A]: [
        row({
          userId: USER_A,
          category: "refill",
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
        USER_A,
        { category: "refill", title: "T", body: "B" },
        { fcm: true, websocket: true, database: true },
        { now: new Date("2025-01-01T12:00:00Z") },
      );
      assertEquals(calls[0].data.channels, {
        fcm: true,
        websocket: true,
        database: true,
      });
      assertEquals(calls[0].data.channelsDropped, {});
    });
  } finally {
    resetPreferenceRepositoryForTests();
  }
});

// ---------------------------------------------------------------------------
// sendToTopic
// ---------------------------------------------------------------------------

Deno.test("service: sendToTopic does NOT touch the preference repo", async () => {
  let calledLoadForUser = false;
  setPreferenceRepositoryForTests({
    loadForUser() {
      calledLoadForUser = true;
      return Promise.resolve([]);
    },
    loadForUsers() {
      return Promise.resolve(new Map());
    },
    upsert() {
      throw new Error("unused");
    },
    deleteRow() {
      return Promise.resolve(false);
    },
  } as unknown as NotificationPreferenceRepository);
  try {
    await withFakeQueue(async (calls) => {
      await sendToTopic("pharmacy_id_t1", {
        category: "refill",
        title: "T",
        body: "B",
      });
      assertEquals(calls.length, 1);
      assertEquals(calls[0].jobType, "send-to-topic");
      assertEquals(calls[0].data.category, "refill");
      assertEquals(calls[0].data.topic, "pharmacy_id_t1");
      assertFalse(calledLoadForUser);
    });
  } finally {
    resetPreferenceRepositoryForTests();
  }
});

// ---------------------------------------------------------------------------
// sendToMultipleUsers
// ---------------------------------------------------------------------------

Deno.test("service: sendToMultipleUsers gates per recipient", async () => {
  setPreferenceRepositoryForTests(
    fakeRepo({
      // A — fully opted out for category.
      [USER_A]: [
        row({
          userId: USER_A,
          category: "refill",
          channel: "all",
          isEnabled: false,
        }),
      ],
      // B — push opted out, in-app allowed.
      [USER_B]: [
        row({
          userId: USER_B,
          category: "refill",
          channel: "push",
          isEnabled: false,
        }),
      ],
      // C — no rows → full default opt-in.
      [USER_C]: [],
    }),
  );
  try {
    await withFakeQueue(async (calls) => {
      const result = await sendToMultipleUsers(
        [USER_A, USER_B, USER_C],
        { category: "refill", title: "T", body: "B" },
      );
      assert(result.success);
      assertEquals(result.skippedUsers, [USER_A]);
      assertEquals(result.deliveredUsers, [USER_B, USER_C]);

      assertEquals(calls.length, 1);
      const data = calls[0].data;
      assertEquals(data.userIds, [USER_B, USER_C]);
      const perUserChannels = data.perUserChannels as Record<
        string,
        Record<string, boolean>
      >;
      assertEquals(perUserChannels[USER_B], {
        websocket: true,
        database: true,
      });
      assertEquals(perUserChannels[USER_C], {
        fcm: true,
        websocket: true,
        database: true,
      });
    });
  } finally {
    resetPreferenceRepositoryForTests();
  }
});

Deno.test("service: sendToMultipleUsers short-circuits when everyone opted out", async () => {
  setPreferenceRepositoryForTests(
    fakeRepo({
      [USER_A]: [
        row({
          userId: USER_A,
          category: "refill",
          channel: "all",
          isEnabled: false,
        }),
      ],
      [USER_B]: [
        row({
          userId: USER_B,
          category: "all",
          channel: "all",
          isEnabled: false,
        }),
      ],
    }),
  );
  try {
    await withFakeQueue(async (calls) => {
      const result = await sendToMultipleUsers(
        [USER_A, USER_B],
        { category: "refill", title: "T", body: "B" },
      );
      assert(result.success);
      assertEquals(calls.length, 0);
      assertEquals(result.skippedUsers, [USER_A, USER_B]);
      assertEquals(result.deliveredUsers, []);
    });
  } finally {
    resetPreferenceRepositoryForTests();
  }
});

Deno.test("service: sendToMultipleUsers with empty list returns success without enqueue", async () => {
  setPreferenceRepositoryForTests(fakeRepo({}));
  try {
    await withFakeQueue(async (calls) => {
      const result = await sendToMultipleUsers(
        [],
        { category: "refill", title: "T", body: "B" },
      );
      assertEquals(calls.length, 0);
      assert(result.success);
    });
  } finally {
    resetPreferenceRepositoryForTests();
  }
});

// ---------------------------------------------------------------------------
// scheduleNotification
// ---------------------------------------------------------------------------

Deno.test("service: scheduleNotification applies the same gate as sendNotification", async () => {
  setPreferenceRepositoryForTests(
    fakeRepo({
      [USER_A]: [
        row({
          userId: USER_A,
          category: "refill",
          channel: "all",
          isEnabled: false,
        }),
      ],
    }),
  );
  try {
    await withFakeQueue(async (calls) => {
      const result = await scheduleNotification(
        USER_A,
        { category: "refill", title: "T", body: "B" },
        new Date(Date.now() + 60_000),
      );
      assert(result.success);
      assert("skipped" in result && result.skipped === true);
      assertEquals(calls.length, 0);
    });
  } finally {
    resetPreferenceRepositoryForTests();
  }
});

// ---------------------------------------------------------------------------
// Category propagation
// ---------------------------------------------------------------------------

Deno.test("service: sendNotification mirrors category at top level of job payload", async () => {
  setPreferenceRepositoryForTests(fakeRepo({}));
  try {
    await withFakeQueue(async (calls) => {
      await sendNotification(USER_A, {
        category: "order_payment",
        title: "T",
        body: "B",
      });
      assertStrictEquals(calls[0].data.category, "order_payment");
      const notif = calls[0].data.notification as { category?: string };
      assertStrictEquals(notif.category, "order_payment");
    });
  } finally {
    resetPreferenceRepositoryForTests();
  }
});
