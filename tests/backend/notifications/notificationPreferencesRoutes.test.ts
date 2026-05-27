/**
 * Issue #42 — handler-level tests for /api/notification-preferences.
 *
 * The routes are tested with a fabricated minimal Oak context (same
 * pattern as `prescriptionValidateSignRoutes.test.ts`). The route
 * repo singleton is swapped via
 * `setNotificationPreferenceRepositoryForRoutes()` so no Postgres
 * connection is touched.
 *
 * Coverage:
 *   - 401 when ctx.state.user is missing (GET / POST / DELETE)
 *   - 400 invalid_category (POST)
 *   - 400 invalid_channel (POST + DELETE)
 *   - 400 invalid_is_enabled (POST)
 *   - 400 invalid_quiet_hours for malformed clock strings (POST)
 *   - 200 happy path GET → returns repo rows
 *   - 200 happy path POST → upsert called with the right input
 *   - 200 happy path DELETE → repo called with the right key
 *   - User isolation: handler ALWAYS uses ctx.state.user.id, never
 *     a `userId` field from the body.
 */

import {
  assert,
  assertEquals,
  assertFalse,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  deleteNotificationPreferenceHandler,
  listNotificationPreferencesHandler,
  resetNotificationPreferenceRepositoryForRoutes,
  setNotificationPreferenceRepositoryForRoutes,
  upsertNotificationPreferenceHandler,
} from "../../../backend/modules/notifications/routes/notificationPreferences.ts";
import type {
  NotificationPreferenceRepository,
  NotificationPreferenceRow,
  UpsertPreferenceInput,
} from "../../../backend/modules/notifications/repositories/notificationPreferenceRepository.ts";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER_ID = "99999999-9999-4999-8999-999999999999";
function fabricate(opts: {
  user?: { id: string } | null;
  body?: unknown;
} = {}) {
  const captured = { status: 0 as number, body: undefined as unknown };
  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? { id: USER_ID },
    } as Record<string, unknown>,
    request: {
      body: (_opts: { type: "json" }) => ({
        value: Promise.resolve(opts.body ?? {}),
      }),
    },
    response: {
      get status() {
        return captured.status;
      },
      set status(v: number) {
        captured.status = v;
      },
      get body() {
        return captured.body;
      },
      set body(v: unknown) {
        captured.body = v;
      },
    },
  };
  return { ctx, captured };
}

interface RepoCalls {
  loadForUser: string[];
  upsert: UpsertPreferenceInput[];
  deleteRow: Array<[string, string, string]>;
}

function fakeRepo(
  fixtures: { rows?: NotificationPreferenceRow[]; deleted?: boolean } = {},
): { repo: NotificationPreferenceRepository; calls: RepoCalls } {
  const calls: RepoCalls = { loadForUser: [], upsert: [], deleteRow: [] };
  const repo: Partial<NotificationPreferenceRepository> = {
    loadForUser(userId: string) {
      calls.loadForUser.push(userId);
      return Promise.resolve(fixtures.rows ?? []);
    },
    upsert(input: UpsertPreferenceInput) {
      calls.upsert.push(input);
      return Promise.resolve({
        id: "saved-id",
        userId: input.userId,
        category: input.category,
        channel: input.channel,
        isEnabled: input.isEnabled,
        muteSensitivePreviews: input.muteSensitivePreviews ?? true,
        quietHoursStart: input.quietHoursStart ?? null,
        quietHoursEnd: input.quietHoursEnd ?? null,
        timezone: input.timezone ?? null,
        createdAt: "2025-05-01T00:00:00Z",
        updatedAt: "2025-05-01T00:00:00Z",
      });
    },
    deleteRow(userId: string, category: string, channel: string) {
      calls.deleteRow.push([userId, category, channel]);
      return Promise.resolve(fixtures.deleted ?? true);
    },
  };
  return { repo: repo as NotificationPreferenceRepository, calls };
}

// ---------------------------------------------------------------------------
// GET
// ---------------------------------------------------------------------------

Deno.test("routes: GET returns 401 without a JWT user", async () => {
  const { repo } = fakeRepo();
  setNotificationPreferenceRepositoryForRoutes(repo);
  try {
    const { ctx, captured } = fabricate({ user: null });
    await listNotificationPreferencesHandler(ctx);
    assertEquals(captured.status, 401);
  } finally {
    resetNotificationPreferenceRepositoryForRoutes();
  }
});

Deno.test("routes: GET returns the user's preference rows", async () => {
  const row: NotificationPreferenceRow = {
    id: "r1",
    userId: USER_ID,
    category: "refill",
    channel: "push",
    isEnabled: false,
    muteSensitivePreviews: true,
    quietHoursStart: null,
    quietHoursEnd: null,
    timezone: null,
    createdAt: "2025-05-01T00:00:00Z",
    updatedAt: "2025-05-01T00:00:00Z",
  };
  const { repo, calls } = fakeRepo({ rows: [row] });
  setNotificationPreferenceRepositoryForRoutes(repo);
  try {
    const { ctx, captured } = fabricate();
    await listNotificationPreferencesHandler(ctx);
    assertEquals(captured.status, 200);
    const body = captured.body as { preferences: NotificationPreferenceRow[] };
    assertEquals(body.preferences.length, 1);
    assertEquals(body.preferences[0].category, "refill");
    // Always scoped to the JWT user.
    assertEquals(calls.loadForUser, [USER_ID]);
  } finally {
    resetNotificationPreferenceRepositoryForRoutes();
  }
});

// ---------------------------------------------------------------------------
// POST validation
// ---------------------------------------------------------------------------

Deno.test("routes: POST returns 401 without a JWT user", async () => {
  const { repo } = fakeRepo();
  setNotificationPreferenceRepositoryForRoutes(repo);
  try {
    const { ctx, captured } = fabricate({
      user: null,
      body: { category: "refill", channel: "push", isEnabled: false },
    });
    await upsertNotificationPreferenceHandler(ctx);
    assertEquals(captured.status, 401);
  } finally {
    resetNotificationPreferenceRepositoryForRoutes();
  }
});

Deno.test("routes: POST rejects missing/empty category with 400", async () => {
  const { repo, calls } = fakeRepo();
  setNotificationPreferenceRepositoryForRoutes(repo);
  try {
    const { ctx, captured } = fabricate({
      body: { channel: "push", isEnabled: false },
    });
    await upsertNotificationPreferenceHandler(ctx);
    assertEquals(captured.status, 400);
    const body = captured.body as { error: string };
    assertEquals(body.error, "invalid_category");
    assertEquals(calls.upsert.length, 0);
  } finally {
    resetNotificationPreferenceRepositoryForRoutes();
  }
});

Deno.test("routes: POST rejects unsupported channel with 400", async () => {
  const { repo, calls } = fakeRepo();
  setNotificationPreferenceRepositoryForRoutes(repo);
  try {
    const { ctx, captured } = fabricate({
      body: { category: "refill", channel: "telepathy", isEnabled: false },
    });
    await upsertNotificationPreferenceHandler(ctx);
    assertEquals(captured.status, 400);
    const body = captured.body as { error: string };
    assertEquals(body.error, "invalid_channel");
    assertEquals(calls.upsert.length, 0);
  } finally {
    resetNotificationPreferenceRepositoryForRoutes();
  }
});

Deno.test("routes: POST rejects non-boolean isEnabled with 400", async () => {
  const { repo } = fakeRepo();
  setNotificationPreferenceRepositoryForRoutes(repo);
  try {
    const { ctx, captured } = fabricate({
      body: { category: "refill", channel: "push", isEnabled: "yes" },
    });
    await upsertNotificationPreferenceHandler(ctx);
    assertEquals(captured.status, 400);
    const body = captured.body as { error: string };
    assertEquals(body.error, "invalid_is_enabled");
  } finally {
    resetNotificationPreferenceRepositoryForRoutes();
  }
});

Deno.test("routes: POST rejects malformed quiet hours with 400", async () => {
  const { repo } = fakeRepo();
  setNotificationPreferenceRepositoryForRoutes(repo);
  try {
    const { ctx, captured } = fabricate({
      body: {
        category: "refill",
        channel: "push",
        isEnabled: true,
        quietHoursStart: "10pm",
        quietHoursEnd: "07:00",
      },
    });
    await upsertNotificationPreferenceHandler(ctx);
    assertEquals(captured.status, 400);
    const body = captured.body as { error: string };
    assertEquals(body.error, "invalid_quiet_hours");
  } finally {
    resetNotificationPreferenceRepositoryForRoutes();
  }
});

// ---------------------------------------------------------------------------
// POST happy path
// ---------------------------------------------------------------------------

Deno.test("routes: POST upserts with quiet hours + tz normalised", async () => {
  const { repo, calls } = fakeRepo();
  setNotificationPreferenceRepositoryForRoutes(repo);
  try {
    const { ctx, captured } = fabricate({
      body: {
        category: "refill",
        channel: "push",
        isEnabled: false,
        quietHoursStart: "22:00",
        quietHoursEnd: "07:00",
        timezone: "Europe/Paris",
      },
    });
    await upsertNotificationPreferenceHandler(ctx);
    assertEquals(captured.status, 200);
    assertEquals(calls.upsert.length, 1);
    const inp = calls.upsert[0];
    assertEquals(inp.userId, USER_ID);
    assertEquals(inp.category, "refill");
    assertEquals(inp.channel, "push");
    assertEquals(inp.isEnabled, false);
    // HH:MM normalised to HH:MM:SS by the validator.
    assertEquals(inp.quietHoursStart, "22:00:00");
    assertEquals(inp.quietHoursEnd, "07:00:00");
    assertEquals(inp.timezone, "Europe/Paris");
  } finally {
    resetNotificationPreferenceRepositoryForRoutes();
  }
});

Deno.test("routes: POST ignores any body.userId and binds to JWT user", async () => {
  // Defensive: if the client sends a foreign userId the handler must
  // never use it — only ctx.state.user.id.
  const { repo, calls } = fakeRepo();
  setNotificationPreferenceRepositoryForRoutes(repo);
  try {
    const { ctx, captured } = fabricate({
      body: {
        // Attempt at injection — must be ignored.
        userId: OTHER_USER_ID,
        category: "refill",
        channel: "push",
        isEnabled: false,
      },
    });
    await upsertNotificationPreferenceHandler(ctx);
    assertEquals(captured.status, 200);
    assertEquals(calls.upsert[0].userId, USER_ID);
    assertFalse(calls.upsert[0].userId === OTHER_USER_ID);
  } finally {
    resetNotificationPreferenceRepositoryForRoutes();
  }
});

// ---------------------------------------------------------------------------
// DELETE
// ---------------------------------------------------------------------------

Deno.test("routes: DELETE rejects missing category/channel with 400", async () => {
  const { repo, calls } = fakeRepo();
  setNotificationPreferenceRepositoryForRoutes(repo);
  try {
    const { ctx, captured } = fabricate({ body: { category: "refill" } });
    await deleteNotificationPreferenceHandler(ctx);
    assertEquals(captured.status, 400);
    assertEquals(calls.deleteRow.length, 0);
  } finally {
    resetNotificationPreferenceRepositoryForRoutes();
  }
});

Deno.test("routes: DELETE forwards (userId, category, channel) tuple to repo", async () => {
  const { repo, calls } = fakeRepo({ deleted: true });
  setNotificationPreferenceRepositoryForRoutes(repo);
  try {
    const { ctx, captured } = fabricate({
      body: { category: "refill", channel: "push" },
    });
    await deleteNotificationPreferenceHandler(ctx);
    assertEquals(captured.status, 200);
    const body = captured.body as { deleted: boolean };
    assert(body.deleted);
    assertEquals(calls.deleteRow, [[USER_ID, "refill", "push"]]);
  } finally {
    resetNotificationPreferenceRepositoryForRoutes();
  }
});

Deno.test("routes: DELETE returns deleted=false when nothing matched", async () => {
  const { repo } = fakeRepo({ deleted: false });
  setNotificationPreferenceRepositoryForRoutes(repo);
  try {
    const { ctx, captured } = fabricate({
      body: { category: "refill", channel: "push" },
    });
    await deleteNotificationPreferenceHandler(ctx);
    assertEquals(captured.status, 200);
    const body = captured.body as { deleted: boolean };
    assertEquals(body.deleted, false);
  } finally {
    resetNotificationPreferenceRepositoryForRoutes();
  }
});

Deno.test("routes: DELETE returns 401 without a JWT user", async () => {
  const { repo } = fakeRepo();
  setNotificationPreferenceRepositoryForRoutes(repo);
  try {
    const { ctx, captured } = fabricate({
      user: null,
      body: { category: "refill", channel: "push" },
    });
    await deleteNotificationPreferenceHandler(ctx);
    assertEquals(captured.status, 401);
  } finally {
    resetNotificationPreferenceRepositoryForRoutes();
  }
});
