/**
 * Issue #42 — preferenceResolver pure-unit tests.
 *
 * The resolver is intentionally I/O-free; these tests pin its
 * behaviour for every branch the route + service layers depend on:
 *
 *   1. Missing preference rows → every channel allowed (default opt-in).
 *   2. Specific opt-out for (category, channel) → only that channel dropped.
 *   3. Wildcard channel='all' opt-out → every channel dropped.
 *   4. Wildcard category='all' opt-out → every category honours it.
 *   5. Opt-out wins over opt-in (a permissive specific row cannot
 *      override a restrictive wildcard row).
 *   6. websocket + database both map to preference channel `in_app`.
 *   7. quiet_hours suppress push only, never websocket/database.
 *   8. quiet_hours respect cross-midnight windows (start > end).
 *   9. quiet_hours respect the row's IANA timezone.
 *  10. quiet_hours rows with NULL start/end are ignored.
 */

import {
  assert,
  assertEquals,
  assertFalse,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { NotificationPreferenceRow } from "../../../backend/modules/notifications/repositories/notificationPreferenceRepository.ts";
import {
  isAllowed,
  isPushInQuietHours,
  resolveEffectiveChannels,
} from "../../../backend/modules/notifications/services/preferenceResolver.ts";

const USER_ID = "11111111-1111-4111-8111-111111111111";

const ALL_CHANNELS = { fcm: true, websocket: true, database: true } as const;
function row(
  partial: Partial<NotificationPreferenceRow> & {
    category: string;
    channel: NotificationPreferenceRow["channel"];
  },
): NotificationPreferenceRow {
  return {
    id: "row-id",
    userId: USER_ID,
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

// ---------------------------------------------------------------------------
// Default opt-in
// ---------------------------------------------------------------------------

Deno.test("resolver: empty rows → every requested channel allowed", () => {
  const result = resolveEffectiveChannels(
    [],
    "refill",
    ALL_CHANNELS,
    new Date("2025-01-01T12:00:00Z"),
  );
  assertEquals(result.channels, ALL_CHANNELS);
  assertFalse(result.allDropped);
  assertEquals(result.skipped, {});
});

// ---------------------------------------------------------------------------
// Specific (category, channel) opt-out
// ---------------------------------------------------------------------------

Deno.test("resolver: specific push opt-out drops only fcm", () => {
  const rows = [
    row({ category: "refill", channel: "push", isEnabled: false }),
  ];
  const result = resolveEffectiveChannels(
    rows,
    "refill",
    ALL_CHANNELS,
    new Date("2025-01-01T12:00:00Z"),
  );
  assertEquals(result.channels, { websocket: true, database: true });
  assertEquals(result.skipped, { fcm: "opted_out" });
  assertFalse(result.allDropped);
});

Deno.test("resolver: in_app opt-out drops both websocket AND database", () => {
  const rows = [
    row({ category: "refill", channel: "in_app", isEnabled: false }),
  ];
  const result = resolveEffectiveChannels(
    rows,
    "refill",
    ALL_CHANNELS,
    new Date("2025-01-01T12:00:00Z"),
  );
  assertEquals(result.channels, { fcm: true });
  assertEquals(result.skipped, {
    websocket: "opted_out",
    database: "opted_out",
  });
  assertFalse(result.allDropped);
});

// ---------------------------------------------------------------------------
// Wildcard channel = 'all'
// ---------------------------------------------------------------------------

Deno.test("resolver: channel='all' opt-out drops every channel", () => {
  const rows = [
    row({ category: "refill", channel: "all", isEnabled: false }),
  ];
  const result = resolveEffectiveChannels(
    rows,
    "refill",
    ALL_CHANNELS,
    new Date("2025-01-01T12:00:00Z"),
  );
  assertEquals(result.channels, {});
  assert(result.allDropped);
  assertEquals(result.skipped, {
    fcm: "opted_out",
    websocket: "opted_out",
    database: "opted_out",
  });
});

// ---------------------------------------------------------------------------
// Wildcard category = 'all'
// ---------------------------------------------------------------------------

Deno.test("resolver: category='all' channel='push' opt-out gates push for any category", () => {
  const rows = [
    row({ category: "all", channel: "push", isEnabled: false }),
  ];
  assertFalse(isAllowed(rows, "refill", "fcm"));
  assertFalse(isAllowed(rows, "order_payment", "fcm"));
  assertFalse(isAllowed(rows, "recurring_plan", "fcm"));
  // in-app surfaces remain allowed.
  assert(isAllowed(rows, "refill", "websocket"));
  assert(isAllowed(rows, "refill", "database"));
});

Deno.test("resolver: category='all' channel='all' opt-out silences user globally", () => {
  const rows = [row({ category: "all", channel: "all", isEnabled: false })];
  const result = resolveEffectiveChannels(
    rows,
    "anything",
    ALL_CHANNELS,
    new Date(),
  );
  assert(result.allDropped);
  assertEquals(result.channels, {});
});

// ---------------------------------------------------------------------------
// Opt-out wins over opt-in
// ---------------------------------------------------------------------------

Deno.test("resolver: an opt-out row is not cancelled by a permissive specific row", () => {
  const rows = [
    row({ category: "all", channel: "push", isEnabled: false }),
    row({ category: "refill", channel: "push", isEnabled: true }),
  ];
  assertFalse(isAllowed(rows, "refill", "fcm"));
});

// ---------------------------------------------------------------------------
// Quiet hours — push only
// ---------------------------------------------------------------------------

Deno.test("resolver: quiet hours suppress push but not in-app", () => {
  // 22:00 → 07:00 quiet hours in UTC, and we're at 23:30 UTC.
  const rows = [
    row({
      category: "refill",
      channel: "push",
      quietHoursStart: "22:00:00",
      quietHoursEnd: "07:00:00",
      timezone: "UTC",
    }),
  ];
  const result = resolveEffectiveChannels(
    rows,
    "refill",
    ALL_CHANNELS,
    new Date("2025-01-01T23:30:00Z"),
  );
  assertEquals(result.channels, { websocket: true, database: true });
  assertEquals(result.skipped, { fcm: "quiet_hours" });
  assertFalse(result.allDropped);
});

Deno.test("resolver: quiet hours cross-midnight matches 03:00", () => {
  const rows = [
    row({
      category: "refill",
      channel: "push",
      quietHoursStart: "22:00",
      quietHoursEnd: "07:00",
      timezone: "UTC",
    }),
  ];
  assert(isPushInQuietHours(rows, "refill", new Date("2025-01-01T03:00:00Z")));
  assert(isPushInQuietHours(rows, "refill", new Date("2025-01-01T22:00:00Z")));
  // 07:00 is the exclusive end.
  assertFalse(
    isPushInQuietHours(rows, "refill", new Date("2025-01-01T07:00:00Z")),
  );
  // Mid-day is allowed.
  assertFalse(
    isPushInQuietHours(rows, "refill", new Date("2025-01-01T12:00:00Z")),
  );
});

Deno.test("resolver: quiet hours respect IANA timezone (Europe/Paris)", () => {
  // 22:00..07:00 in Europe/Paris. At 21:00 UTC in winter, Paris is
  // 22:00 → INSIDE quiet hours. At 06:00 UTC, Paris is 07:00 → OUTSIDE.
  const rows = [
    row({
      category: "refill",
      channel: "push",
      quietHoursStart: "22:00",
      quietHoursEnd: "07:00",
      timezone: "Europe/Paris",
    }),
  ];
  assert(isPushInQuietHours(rows, "refill", new Date("2025-01-15T21:00:00Z")));
  assertFalse(
    isPushInQuietHours(rows, "refill", new Date("2025-01-15T06:00:00Z")),
  );
});

Deno.test("resolver: rows without quiet hours are ignored", () => {
  const rows = [
    row({
      category: "refill",
      channel: "push",
      quietHoursStart: null,
      quietHoursEnd: null,
    }),
  ];
  assertFalse(
    isPushInQuietHours(rows, "refill", new Date("2025-01-01T23:30:00Z")),
  );
});

Deno.test("resolver: same-time quiet window (start == end) is empty", () => {
  const rows = [
    row({
      category: "refill",
      channel: "push",
      quietHoursStart: "08:00",
      quietHoursEnd: "08:00",
      timezone: "UTC",
    }),
  ];
  // Never inside an empty window.
  assertFalse(
    isPushInQuietHours(rows, "refill", new Date("2025-01-01T08:00:00Z")),
  );
});

Deno.test("resolver: requested channels = only fcm → only fcm gated", () => {
  const rows = [row({ category: "refill", channel: "in_app", isEnabled: false })];
  // Only `fcm` requested. The in_app opt-out should NOT make
  // allDropped true if the caller didn't even ask for in_app.
  const result = resolveEffectiveChannels(
    rows,
    "refill",
    { fcm: true },
    new Date(),
  );
  assertEquals(result.channels, { fcm: true });
  assertFalse(result.allDropped);
});

Deno.test("resolver: missing channel in request not added to skipped", () => {
  const rows = [row({ category: "refill", channel: "push", isEnabled: false })];
  const result = resolveEffectiveChannels(
    rows,
    "refill",
    { websocket: true },
    new Date(),
  );
  assertEquals(result.channels, { websocket: true });
  // No `fcm` entry in skipped — it wasn't requested.
  assertEquals(result.skipped, {});
});
