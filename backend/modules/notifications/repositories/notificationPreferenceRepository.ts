/**
 * NotificationPreferenceRepository (issue #42).
 *
 * Data-access layer for `public.notification_preferences` (migration
 * 027). The table stores per-user × per-category × per-channel
 * opt-out flags plus per-row quiet hours. Default behaviour is
 * opt-in: a user with NO row receives every notification.
 *
 * Channel taxonomy
 * ----------------
 * The DB CHECK constrains `channel` to one of:
 *   `in_app` | `email` | `sms` | `push` | `all`
 *
 * The `category` column is free-text on purpose (the handlers, not
 * the DB, own the canonical list — see PreferenceCategory below).
 * `category='all'` is a documented wildcard that we honour at the
 * resolver layer.
 *
 * Why a thin DAO + a separate resolver?
 * -------------------------------------
 * `loadForUser(userId)` returns the raw rows; all
 * priority / wildcard / quiet-hours math lives in
 * `preferenceResolver.ts` so it is unit-testable WITHOUT a database.
 * The repo's job is to read + write — nothing more.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";

export type PreferenceChannel = "in_app" | "email" | "sms" | "push" | "all";

/**
 * Canonical category vocabulary used by handlers. Free strings are
 * accepted by the DB but adding a new value here keeps the codebase
 * grep-able and lets the route validator reject typos.
 */
export const KNOWN_PREFERENCE_CATEGORIES = [
  "all",
  "appointment",
  "clinic_alert",
  "messaging",
  "order_payment",
  "pharmacy_alert",
  "pharmacy_stock",
  "prescription",
  "recurring_plan",
  "refill",
  "regulatory",
  "security",
  "system",
] as const;
export type KnownPreferenceCategory =
  typeof KNOWN_PREFERENCE_CATEGORIES[number];

export interface NotificationPreferenceRow {
  id: string;
  userId: string;
  category: string;
  channel: PreferenceChannel;
  isEnabled: boolean;
  muteSensitivePreviews: boolean;
  /** "HH:MM:SS" — null when not configured. */
  quietHoursStart: string | null;
  /** "HH:MM:SS" — null when not configured. */
  quietHoursEnd: string | null;
  /** IANA TZ id (e.g. "Europe/Paris") — null = treat as UTC. */
  timezone: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertPreferenceInput {
  userId: string;
  category: string;
  channel: PreferenceChannel;
  isEnabled: boolean;
  muteSensitivePreviews?: boolean;
  quietHoursStart?: string | null;
  quietHoursEnd?: string | null;
  timezone?: string | null;
}

const SELECT_COLS = `
  id::text                    AS id,
  user_id::text               AS user_id,
  category,
  channel,
  is_enabled,
  mute_sensitive_previews,
  to_char(quiet_hours_start, 'HH24:MI:SS') AS quiet_hours_start,
  to_char(quiet_hours_end,   'HH24:MI:SS') AS quiet_hours_end,
  timezone,
  created_at,
  updated_at
`;

// Minimal querier surface: prod uses postgresService directly; tests
// can pass a fake.
export interface PreferenceQuerier {
  query(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[] }>;
}

function rowToPreference(row: Record<string, unknown>): NotificationPreferenceRow {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    category: String(row.category),
    channel: String(row.channel) as PreferenceChannel,
    isEnabled: Boolean(row.is_enabled),
    muteSensitivePreviews: Boolean(row.mute_sensitive_previews),
    quietHoursStart: row.quiet_hours_start
      ? String(row.quiet_hours_start)
      : null,
    quietHoursEnd: row.quiet_hours_end ? String(row.quiet_hours_end) : null,
    timezone: row.timezone ? String(row.timezone) : null,
    createdAt: row.created_at ? String(row.created_at) : "",
    updatedAt: row.updated_at ? String(row.updated_at) : "",
  };
}

export class NotificationPreferenceRepository {
  constructor(private readonly db: PreferenceQuerier = postgresService) {}

  /**
   * Load every preference row for a user. The resolver layer then
   * decides which rows apply to a given (category, channel) request.
   *
   * Returns [] if the user has no preferences (default: opt-in).
   */
  async loadForUser(userId: string): Promise<NotificationPreferenceRow[]> {
    const { rows } = await this.db.query(
      `SELECT ${SELECT_COLS}
       FROM public.notification_preferences
       WHERE user_id = $1::uuid
       ORDER BY category, channel`,
      [userId],
    );
    return rows.map(rowToPreference);
  }

  /**
   * Batch variant for `sendToMultipleUsers`. Returns a Map keyed by
   * userId with each user's preference rows. Users with no rows are
   * still represented (empty array) so callers can iterate without
   * undefined-checks.
   */
  async loadForUsers(
    userIds: string[],
  ): Promise<Map<string, NotificationPreferenceRow[]>> {
    const result = new Map<string, NotificationPreferenceRow[]>();
    for (const id of userIds) result.set(id, []);
    if (userIds.length === 0) return result;

    const { rows } = await this.db.query(
      `SELECT ${SELECT_COLS}
       FROM public.notification_preferences
       WHERE user_id = ANY($1::uuid[])
       ORDER BY user_id, category, channel`,
      [userIds],
    );
    for (const raw of rows) {
      const pref = rowToPreference(raw);
      const bucket = result.get(pref.userId) ?? [];
      bucket.push(pref);
      result.set(pref.userId, bucket);
    }
    return result;
  }

  /**
   * Insert-or-update a single preference row. Unique on
   * `(user_id, category, channel)` — `ON CONFLICT` flips the
   * existing row in place.
   *
   * The route layer is the only place that calls this directly; the
   * send path is READ-ONLY against preferences.
   */
  async upsert(input: UpsertPreferenceInput): Promise<NotificationPreferenceRow> {
    const { rows } = await this.db.query(
      `INSERT INTO public.notification_preferences (
         user_id, category, channel, is_enabled, mute_sensitive_previews,
         quiet_hours_start, quiet_hours_end, timezone
       )
       VALUES (
         $1::uuid, $2, $3, $4, $5,
         $6::time, $7::time, $8
       )
       ON CONFLICT (user_id, category, channel) DO UPDATE
         SET is_enabled              = EXCLUDED.is_enabled,
             mute_sensitive_previews = EXCLUDED.mute_sensitive_previews,
             quiet_hours_start       = EXCLUDED.quiet_hours_start,
             quiet_hours_end         = EXCLUDED.quiet_hours_end,
             timezone                = EXCLUDED.timezone,
             updated_at              = now()
       RETURNING ${SELECT_COLS}`,
      [
        input.userId,
        input.category,
        input.channel,
        input.isEnabled,
        input.muteSensitivePreviews ?? true,
        input.quietHoursStart ?? null,
        input.quietHoursEnd ?? null,
        input.timezone ?? null,
      ],
    );
    if (rows.length === 0) {
      throw new Error("notification_preferences upsert returned no row");
    }
    return rowToPreference(rows[0]);
  }

  /**
   * Reset a single preference row to the default (opt-in / no quiet
   * hours) by deleting it. Returns true if a row was deleted.
   */
  async deleteRow(
    userId: string,
    category: string,
    channel: PreferenceChannel,
  ): Promise<boolean> {
    const { rows } = await this.db.query(
      `DELETE FROM public.notification_preferences
       WHERE user_id = $1::uuid AND category = $2 AND channel = $3
       RETURNING id`,
      [userId, category, channel],
    );
    return rows.length > 0;
  }
}

export const notificationPreferenceRepository =
  new NotificationPreferenceRepository();
