/**
 * preferenceResolver — pure decision logic for issue #42.
 *
 * Inputs:
 *   - the rows returned by `NotificationPreferenceRepository.loadForUser`
 *   - a `(category, requestedChannels)` send request
 *   - the current time (injected so unit tests are deterministic)
 *
 * Outputs:
 *   - `EffectiveChannels` — the subset of requested channels that
 *     PASSED the preference check. If every channel is off the caller
 *     should skip the queue entirely.
 *   - `SkipReason` per dropped channel — included on the return value
 *     so the service layer can log + emit a structured response.
 *
 * The module is intentionally I/O-free so we can drive it from unit
 * tests without touching Postgres.
 *
 * ----------------------------------------------------------------------
 * Channel mapping (internal -> DB preference channel)
 * ----------------------------------------------------------------------
 *   fcm        -> push      (Firebase Cloud Messaging push)
 *   websocket  -> in_app    (real-time in-app surface)
 *   database   -> in_app    (persistent inbox row in public.notifications)
 *
 *   email / sms preference channels exist in the DB schema but have
 *   no internal channel wired today; they are reserved for future
 *   delivery channels.
 *
 * Wildcards
 * ---------
 *   - A row with `channel = 'all'` covers every channel.
 *   - A row with `category = 'all'` covers every category.
 *   - An opt-out (is_enabled=false) anywhere in the applicable rows
 *     wins. We never let an opt-in row override an opt-out row.
 *
 * Quiet hours (push only)
 * -----------------------
 *   - Only applies to the `push` channel. In-app surfaces are not
 *     gated by quiet hours.
 *   - Resolved per applicable row. If ANY applicable row's
 *     `[quiet_hours_start, quiet_hours_end)` window covers `now` in
 *     that row's timezone, push is suppressed.
 *   - Windows that cross midnight (start > end) are supported: e.g.
 *     22:00..07:00 means push is suppressed from 22:00 through
 *     07:00 the next morning.
 */

import type {
  NotificationPreferenceRow,
  PreferenceChannel,
} from "../repositories/notificationPreferenceRepository.ts";

/** Internal channels accepted by `notificationQueue`. */
export interface InternalChannels {
  fcm?: boolean;
  websocket?: boolean;
  database?: boolean;
}

export type InternalChannelKey = "fcm" | "websocket" | "database";

/** Why a single channel was dropped from the requested set. */
export type SkipReason = "opted_out" | "quiet_hours";

export interface EffectiveChannels {
  /** Channels that survived the preference check. */
  channels: InternalChannels;
  /**
   * Per-channel reason a channel was dropped (only present when
   * dropped). Useful for structured response payloads + logging.
   */
  skipped: Partial<Record<InternalChannelKey, SkipReason>>;
  /** True iff every requested channel was dropped. */
  allDropped: boolean;
}

const INTERNAL_TO_PREF: Record<InternalChannelKey, PreferenceChannel> = {
  fcm: "push",
  websocket: "in_app",
  database: "in_app",
};

/**
 * Return rows that apply to (category, channel). A row applies when
 *   row.category in {requestedCategory, 'all'}
 *   AND row.channel in {prefChannel, 'all'}
 */
function applicableRows(
  rows: ReadonlyArray<NotificationPreferenceRow>,
  category: string,
  prefChannel: PreferenceChannel,
): NotificationPreferenceRow[] {
  return rows.filter((r) =>
    (r.category === category || r.category === "all") &&
    (r.channel === prefChannel || r.channel === "all")
  );
}

/** Is the (category, channel) combination opted-in for this user? */
export function isAllowed(
  rows: ReadonlyArray<NotificationPreferenceRow>,
  category: string,
  internalChannel: InternalChannelKey,
): boolean {
  const prefChannel = INTERNAL_TO_PREF[internalChannel];
  const applicable = applicableRows(rows, category, prefChannel);
  // Default opt-in: no row → allowed. Any disabled applicable row
  // wins over any enabled one (defensive — opt-out trumps opt-in).
  return applicable.every((r) => r.isEnabled);
}

/** Parse "HH:MM" or "HH:MM:SS" into minutes-since-midnight. */
function parseClockToMinutes(value: string | null): number | null {
  if (!value) return null;
  const parts = value.split(":");
  if (parts.length < 2) return null;
  const hh = Number(parts[0]);
  const mm = Number(parts[1]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

/**
 * Get the "wall clock" (minutes-since-midnight) for `now` in the
 * preference row's timezone, falling back to UTC when no tz is set.
 *
 * Uses `Intl.DateTimeFormat` so we avoid pulling a TZ library. The
 * `hour12: false` + `hourCycle: 'h23'` combination keeps midnight
 * rendered as `00`, not `24`.
 */
function nowMinutesInTimezone(now: Date, tz: string | null): number {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz ?? "UTC",
    hour12: false,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  });
  const parts = formatter.formatToParts(now);
  let hh = 0;
  let mm = 0;
  for (const p of parts) {
    if (p.type === "hour") hh = Number(p.value);
    else if (p.type === "minute") mm = Number(p.value);
  }
  return hh * 60 + mm;
}

/**
 * Is `nowMin` (minutes-since-midnight) inside [start, end)?
 *
 * Supports cross-midnight windows where `start > end`
 * (e.g. 22:00..07:00 → matches 23:30 AND 03:00).
 */
function withinClockWindow(
  nowMin: number,
  startMin: number,
  endMin: number,
): boolean {
  if (startMin === endMin) return false; // empty window
  if (startMin < endMin) {
    return nowMin >= startMin && nowMin < endMin;
  }
  // Cross-midnight: [start, 24h) ∪ [0, end).
  return nowMin >= startMin || nowMin < endMin;
}

/**
 * Push-only. Returns true when ANY applicable row has a configured
 * quiet-hours window that covers `now`.
 */
export function isPushInQuietHours(
  rows: ReadonlyArray<NotificationPreferenceRow>,
  category: string,
  now: Date,
): boolean {
  const applicable = applicableRows(rows, category, "push");
  for (const r of applicable) {
    const startMin = parseClockToMinutes(r.quietHoursStart);
    const endMin = parseClockToMinutes(r.quietHoursEnd);
    if (startMin == null || endMin == null) continue;
    const nowMin = nowMinutesInTimezone(now, r.timezone);
    if (withinClockWindow(nowMin, startMin, endMin)) return true;
  }
  return false;
}

/**
 * Compute the channel set that survives preference checks.
 *
 * `requested` is the caller-provided channel mask (typically
 * `{ fcm: true, websocket: true, database: true }`).
 *
 * - A channel that the user opted out of is dropped with
 *   reason `opted_out`.
 * - The `fcm` channel is also dropped with reason `quiet_hours` if
 *   the user has a quiet-hours window covering `now`.
 * - `websocket` and `database` are NEVER suppressed by quiet hours —
 *   in-app surfaces should keep working so the user can catch up
 *   when they next open the app.
 */
export function resolveEffectiveChannels(
  rows: ReadonlyArray<NotificationPreferenceRow>,
  category: string,
  requested: InternalChannels,
  now: Date = new Date(),
): EffectiveChannels {
  const channels: InternalChannels = {};
  const skipped: Partial<Record<InternalChannelKey, SkipReason>> = {};

  for (const key of ["fcm", "websocket", "database"] as const) {
    if (requested[key] !== true) continue;
    if (!isAllowed(rows, category, key)) {
      skipped[key] = "opted_out";
      continue;
    }
    if (key === "fcm" && isPushInQuietHours(rows, category, now)) {
      skipped[key] = "quiet_hours";
      continue;
    }
    channels[key] = true;
  }

  const allDropped = channels.fcm !== true && channels.websocket !== true &&
    channels.database !== true;
  return { channels, skipped, allDropped };
}
