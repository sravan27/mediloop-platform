/**
 * Issue #42 — NotificationPreferenceRepository tests.
 *
 * The repo is a thin DAO around `public.notification_preferences`.
 * We drive it with a fake `PreferenceQuerier` that records every SQL
 * call so we can assert the exact statement (CRUD + the `to_char`
 * shape we depend on in the resolver).
 */

import {
  assert,
  assertEquals,
  assertRejects,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  NotificationPreferenceRepository,
  type PreferenceQuerier,
} from "../../../backend/modules/notifications/repositories/notificationPreferenceRepository.ts";

// The repo import transitively pulls postgresService, which keeps a
// fetch keepalive socket open at module load. We don't care about
// that lifetime here — every query is mocked.
const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
const test = (name: string, fn: () => Promise<void> | void) =>
  Deno.test({ ...testOpts, name, fn });

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";

interface FakeQueryCall {
  sql: string;
  params?: unknown[];
}
function makeQuerier(
  rows: Record<string, unknown>[] | ((call: FakeQueryCall) => Record<string, unknown>[]),
): { db: PreferenceQuerier; calls: FakeQueryCall[] } {
  const calls: FakeQueryCall[] = [];
  const db: PreferenceQuerier = {
    query(sql: string, params?: unknown[]) {
      calls.push({ sql, params });
      const body = typeof rows === "function" ? rows({ sql, params }) : rows;
      return Promise.resolve({ rows: body });
    },
  };
  return { db, calls };
}

function row(partial: Record<string, unknown>): Record<string, unknown> {
  return {
    id: "pref-row-id",
    user_id: USER_A,
    category: "refill",
    channel: "push",
    is_enabled: true,
    mute_sensitive_previews: true,
    quiet_hours_start: null,
    quiet_hours_end: null,
    timezone: null,
    created_at: "2025-05-01T00:00:00Z",
    updated_at: "2025-05-01T00:00:00Z",
    ...partial,
  };
}

// ---------------------------------------------------------------------------
// loadForUser
// ---------------------------------------------------------------------------

test("repo: loadForUser returns mapped rows", async () => {
  const { db, calls } = makeQuerier([
    row({}),
    row({
      id: "row-2",
      category: "recurring_plan",
      channel: "all",
      is_enabled: false,
      quiet_hours_start: "22:00:00",
      quiet_hours_end: "07:00:00",
      timezone: "Europe/Paris",
    }),
  ]);
  const repo = new NotificationPreferenceRepository(db);
  const result = await repo.loadForUser(USER_A);

  assertEquals(result.length, 2);
  assertEquals(result[0].category, "refill");
  assertEquals(result[0].channel, "push");
  assertEquals(result[0].isEnabled, true);
  assertEquals(result[1].channel, "all");
  assertEquals(result[1].isEnabled, false);
  assertEquals(result[1].quietHoursStart, "22:00:00");
  assertEquals(result[1].timezone, "Europe/Paris");

  assertEquals(calls.length, 1);
  assertEquals(calls[0].params, [USER_A]);
  assertStringIncludes(calls[0].sql, "FROM public.notification_preferences");
  assertStringIncludes(calls[0].sql, "WHERE user_id = $1::uuid");
});

test("repo: loadForUser returns [] when nothing stored (default opt-in)", async () => {
  const { db } = makeQuerier([]);
  const repo = new NotificationPreferenceRepository(db);
  const result = await repo.loadForUser(USER_A);
  assertEquals(result, []);
});

// ---------------------------------------------------------------------------
// loadForUsers
// ---------------------------------------------------------------------------

test("repo: loadForUsers batches and isolates rows per user", async () => {
  const { db, calls } = makeQuerier([
    row({ user_id: USER_A, category: "refill" }),
    row({ user_id: USER_A, category: "recurring_plan" }),
    row({ user_id: USER_B, category: "order_payment" }),
  ]);
  const repo = new NotificationPreferenceRepository(db);
  const result = await repo.loadForUsers([USER_A, USER_B]);

  assertEquals(result.size, 2);
  assertEquals(result.get(USER_A)?.length, 2);
  assertEquals(result.get(USER_B)?.length, 1);
  for (const r of result.get(USER_B) ?? []) {
    assertEquals(r.userId, USER_B);
  }

  assertEquals(calls.length, 1);
  assertEquals(calls[0].params, [[USER_A, USER_B]]);
});

test("repo: loadForUsers includes empty-array entries for users with no rows", async () => {
  const { db } = makeQuerier([row({ user_id: USER_A })]);
  const repo = new NotificationPreferenceRepository(db);
  const result = await repo.loadForUsers([USER_A, USER_B]);
  assertEquals(result.get(USER_A)?.length, 1);
  assertEquals(result.get(USER_B), []);
});

test("repo: loadForUsers short-circuits on empty list", async () => {
  const { db, calls } = makeQuerier([]);
  const repo = new NotificationPreferenceRepository(db);
  const result = await repo.loadForUsers([]);
  assertEquals(result.size, 0);
  // No SQL fired.
  assertEquals(calls.length, 0);
});

// ---------------------------------------------------------------------------
// upsert
// ---------------------------------------------------------------------------

test("repo: upsert sends ON CONFLICT and returns the new row", async () => {
  const { db, calls } = makeQuerier([
    row({
      category: "refill",
      channel: "push",
      is_enabled: false,
      quiet_hours_start: "22:00:00",
      quiet_hours_end: "07:00:00",
      timezone: "Europe/Paris",
    }),
  ]);
  const repo = new NotificationPreferenceRepository(db);
  const saved = await repo.upsert({
    userId: USER_A,
    category: "refill",
    channel: "push",
    isEnabled: false,
    quietHoursStart: "22:00",
    quietHoursEnd: "07:00",
    timezone: "Europe/Paris",
  });

  assertEquals(saved.isEnabled, false);
  assertEquals(saved.category, "refill");
  assertEquals(saved.channel, "push");
  assertEquals(saved.quietHoursStart, "22:00:00");
  assertEquals(saved.timezone, "Europe/Paris");

  assertEquals(calls.length, 1);
  assertStringIncludes(calls[0].sql, "INSERT INTO public.notification_preferences");
  assertStringIncludes(calls[0].sql, "ON CONFLICT (user_id, category, channel)");
  assertEquals(calls[0].params, [
    USER_A,
    "refill",
    "push",
    false,
    true,
    "22:00",
    "07:00",
    "Europe/Paris",
  ]);
});

test("repo: upsert defaults muteSensitivePreviews to true", async () => {
  const { db, calls } = makeQuerier([row({})]);
  const repo = new NotificationPreferenceRepository(db);
  await repo.upsert({
    userId: USER_A,
    category: "refill",
    channel: "push",
    isEnabled: true,
  });
  assertEquals(calls[0].params?.[4], true);
});

test("repo: upsert throws when DB returns no row", async () => {
  const { db } = makeQuerier([]);
  const repo = new NotificationPreferenceRepository(db);
  await assertRejects(
    () =>
      repo.upsert({
        userId: USER_A,
        category: "refill",
        channel: "push",
        isEnabled: true,
      }),
    Error,
    "upsert returned no row",
  );
});

// ---------------------------------------------------------------------------
// deleteRow
// ---------------------------------------------------------------------------

test("repo: deleteRow returns true when a row was deleted", async () => {
  const { db, calls } = makeQuerier([{ id: "row-id" }]);
  const repo = new NotificationPreferenceRepository(db);
  const ok = await repo.deleteRow(USER_A, "refill", "push");
  assert(ok);
  assertStringIncludes(calls[0].sql, "DELETE FROM public.notification_preferences");
  assertEquals(calls[0].params, [USER_A, "refill", "push"]);
});

test("repo: deleteRow returns false when no row matched", async () => {
  const { db } = makeQuerier([]);
  const repo = new NotificationPreferenceRepository(db);
  const ok = await repo.deleteRow(USER_A, "refill", "push");
  assertEquals(ok, false);
});
