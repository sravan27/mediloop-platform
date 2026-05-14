/**
 * Notification preferences routes (issue #42).
 *
 *   GET    /api/notification-preferences          list caller's preferences
 *   POST   /api/notification-preferences          upsert one row
 *   DELETE /api/notification-preferences          reset one row (category+channel)
 *
 * Auth model
 * ----------
 * The authenticated user can only read / mutate THEIR OWN
 * preferences. There is no admin override here — the row's
 * `user_id` is bound to `ctx.state.user.id` server-side.
 *
 * Validation
 * ----------
 * - `channel` must be one of `in_app | email | sms | push | all`
 *   (CHECK-constrained in migration 027 — we reject early for a
 *   clean 400 instead of a 500 from the DB error).
 * - `category` is free-text, but must be non-empty and ≤ 64 chars.
 *   The handlers passing categories use the canonical set in
 *   `KNOWN_PREFERENCE_CATEGORIES`; rows pinned to an unknown
 *   category are still honoured by the resolver (they just won't
 *   match any send-site until a handler adopts that name).
 * - `quietHoursStart` / `quietHoursEnd` must parse as `HH:MM` or
 *   `HH:MM:SS`. The DB column type is `TIME`.
 * - `timezone` is accepted as-is and validated lazily by
 *   `Intl.DateTimeFormat` at resolve time. Invalid TZs simply
 *   resolve to UTC (intentional — never reject a save because of
 *   a typo the client can fix later).
 */

import { Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  KNOWN_PREFERENCE_CATEGORIES,
  type NotificationPreferenceRepository,
  notificationPreferenceRepository,
  type PreferenceChannel,
} from "../repositories/notificationPreferenceRepository.ts";
import { notificationsWriteRateLimiter } from "../../../shared/middleware/rateLimitMiddleware.ts";

const router = new Router();

// ---------------------------------------------------------------------------
// Test injection — lets the route handler tests swap the singleton repo
// without going through HTTP / postgres.
// ---------------------------------------------------------------------------

let routeRepo: NotificationPreferenceRepository =
  notificationPreferenceRepository;

export function setNotificationPreferenceRepositoryForRoutes(
  repo: NotificationPreferenceRepository,
): void {
  routeRepo = repo;
}

export function resetNotificationPreferenceRepositoryForRoutes(): void {
  routeRepo = notificationPreferenceRepository;
}

const PREF_CHANNELS: ReadonlySet<PreferenceChannel> = new Set<PreferenceChannel>(
  ["in_app", "email", "sms", "push", "all"],
);

const HH_MM_RE = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

function requireUserId(ctx: {
  state: Record<string, unknown>;
  response: { status: number; body: unknown };
}): string | null {
  const u = ctx.state.user as { id?: string } | undefined;
  if (!u?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return null;
  }
  return u.id;
}

function validateChannel(value: unknown): PreferenceChannel | null {
  if (typeof value !== "string") return null;
  return PREF_CHANNELS.has(value as PreferenceChannel)
    ? (value as PreferenceChannel)
    : null;
}

function validateCategory(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 64) return null;
  // Soft-warn for unknown categories so devs can spot typos in logs.
  if (
    !(KNOWN_PREFERENCE_CATEGORIES as ReadonlyArray<string>).includes(trimmed)
  ) {
    console.info(
      `[notificationPreferences] accepting unknown category="${trimmed}" (not in KNOWN_PREFERENCE_CATEGORIES — no handler will fire on it yet)`,
    );
  }
  return trimmed;
}

function validateClock(value: unknown): string | null {
  if (value == null) return null; // explicit null clears
  if (typeof value !== "string") return undefined as unknown as string | null; // sentinel for invalid
  const m = value.match(HH_MM_RE);
  if (!m) return undefined as unknown as string | null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  const ss = m[3] != null ? Number(m[3]) : 0;
  if (
    hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59
  ) {
    return undefined as unknown as string | null;
  }
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${
    String(ss).padStart(2, "0")
  }`;
}

interface UpsertBody {
  category?: unknown;
  channel?: unknown;
  isEnabled?: unknown;
  muteSensitivePreviews?: unknown;
  quietHoursStart?: unknown;
  quietHoursEnd?: unknown;
  timezone?: unknown;
}

interface DeleteBody {
  category?: unknown;
  channel?: unknown;
}

// Lightweight context shape so the named handlers can be unit-tested
// with a fabricated object — no full Oak Application or HTTP server.
type PreferencesCtx = {
  state: Record<string, unknown>;
  request: {
    body: (opts: { type: "json" }) => { value: Promise<unknown> };
  };
  response: { status: number; body: unknown };
};

// ---------------------------------------------------------------------------
// Named handlers (exported for unit tests)
// ---------------------------------------------------------------------------

export async function listNotificationPreferencesHandler(
  ctx: PreferencesCtx,
): Promise<void> {
  try {
    const userId = requireUserId(ctx);
    if (!userId) return;
    const rows = await routeRepo.loadForUser(userId);
    ctx.response.status = 200;
    ctx.response.body = { preferences: rows };
  } catch (err) {
    console.error("[notificationPreferences] GET error:", err);
    ctx.response.status = 500;
    ctx.response.body = { error: "internal_error" };
  }
}

export async function upsertNotificationPreferenceHandler(
  ctx: PreferencesCtx,
): Promise<void> {
  try {
    const userId = requireUserId(ctx);
    if (!userId) return;

    const body = (await ctx.request.body({ type: "json" }).value) as UpsertBody;
    const category = validateCategory(body?.category);
    const channel = validateChannel(body?.channel);
    if (!category) {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "invalid_category",
        message: "`category` is required (1-64 chars).",
      };
      return;
    }
    if (!channel) {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "invalid_channel",
        message: "`channel` must be one of in_app, email, sms, push, all.",
      };
      return;
    }
    if (typeof body?.isEnabled !== "boolean") {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "invalid_is_enabled",
        message: "`isEnabled` must be a boolean.",
      };
      return;
    }
    const qhStart = validateClock(body?.quietHoursStart ?? null);
    const qhEnd = validateClock(body?.quietHoursEnd ?? null);
    if (
      (body?.quietHoursStart != null && qhStart === undefined) ||
      (body?.quietHoursEnd != null && qhEnd === undefined)
    ) {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "invalid_quiet_hours",
        message:
          "`quietHoursStart`/`quietHoursEnd` must match HH:MM or HH:MM:SS.",
      };
      return;
    }
    const timezone = body?.timezone == null
      ? null
      : (typeof body.timezone === "string" && body.timezone.trim().length > 0
        ? body.timezone.trim()
        : null);
    const muteSensitivePreviews = typeof body?.muteSensitivePreviews ===
        "boolean"
      ? body.muteSensitivePreviews
      : true;

    const saved = await routeRepo.upsert({
      userId,
      category,
      channel,
      isEnabled: body.isEnabled,
      muteSensitivePreviews,
      quietHoursStart: qhStart ?? null,
      quietHoursEnd: qhEnd ?? null,
      timezone,
    });

    ctx.response.status = 200;
    ctx.response.body = { preference: saved };
  } catch (err) {
    console.error("[notificationPreferences] POST error:", err);
    ctx.response.status = 500;
    ctx.response.body = { error: "internal_error" };
  }
}

export async function deleteNotificationPreferenceHandler(
  ctx: PreferencesCtx,
): Promise<void> {
  try {
    const userId = requireUserId(ctx);
    if (!userId) return;
    const body = (await ctx.request.body({ type: "json" }).value) as DeleteBody;
    const category = validateCategory(body?.category);
    const channel = validateChannel(body?.channel);
    if (!category || !channel) {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "invalid_target",
        message: "`category` and `channel` are required.",
      };
      return;
    }
    const deleted = await routeRepo.deleteRow(userId, category, channel);
    ctx.response.status = 200;
    ctx.response.body = { deleted };
  } catch (err) {
    console.error("[notificationPreferences] DELETE error:", err);
    ctx.response.status = 500;
    ctx.response.body = { error: "internal_error" };
  }
}

// ---------------------------------------------------------------------------
// Router wiring
// ---------------------------------------------------------------------------

router.get(
  "/api/notification-preferences",
  listNotificationPreferencesHandler as unknown as (
    ctx: RouterContext<string>,
  ) => Promise<void>,
);

router.post(
  "/api/notification-preferences",
  notificationsWriteRateLimiter,
  upsertNotificationPreferenceHandler as unknown as (
    ctx: RouterContext<string>,
  ) => Promise<void>,
);

router.delete(
  "/api/notification-preferences",
  notificationsWriteRateLimiter,
  deleteNotificationPreferenceHandler as unknown as (
    ctx: RouterContext<string>,
  ) => Promise<void>,
);

export const notificationPreferencesRoutes = router;
