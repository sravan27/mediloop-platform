/**
 * Slice 9c — Unit tests for the pure helpers in the cross-tenant
 * availability conflict guard.
 *
 * The DB-aware functions (`assertNoAvailabilityConflict`,
 * `assertNoBookingConflict`) are exercised via the route-level
 * integration tests; here we lock down the pure overlap logic, which
 * is the part that is easy to get wrong (off-by-one on half-open
 * intervals, malformed times, etc.).
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  minutesFromHHMM,
  slotsOverlap,
} from "../../backend/modules/clinical/services/crossTenantAvailabilityGuard.ts";

Deno.test("minutesFromHHMM — happy paths", () => {
  assertEquals(minutesFromHHMM("09:00"), 540);
  assertEquals(minutesFromHHMM("00:00"), 0);
  assertEquals(minutesFromHHMM("23:59"), 23 * 60 + 59);
  assertEquals(minutesFromHHMM("8:30"), 510);
});

Deno.test("minutesFromHHMM — malformed input → NaN", () => {
  assertEquals(Number.isNaN(minutesFromHHMM("")), true);
  assertEquals(Number.isNaN(minutesFromHHMM("noon")), true);
  assertEquals(Number.isNaN(minutesFromHHMM("24:00")), true);
  assertEquals(Number.isNaN(minutesFromHHMM("12:60")), true);
  assertEquals(Number.isNaN(minutesFromHHMM(null)), true);
  assertEquals(Number.isNaN(minutesFromHHMM(undefined)), true);
});

Deno.test("slotsOverlap — different days never conflict", () => {
  assertEquals(
    slotsOverlap(
      { dayOfWeek: 1, startTime: "09:00", endTime: "12:00" },
      { dayOfWeek: 2, startTime: "09:00", endTime: "12:00" },
    ),
    false,
  );
});

Deno.test("slotsOverlap — exactly touching intervals do NOT conflict (half-open)", () => {
  // 09:00–12:00 and 12:00–15:00 are adjacent, not overlapping.
  assertEquals(
    slotsOverlap(
      { dayOfWeek: 1, startTime: "09:00", endTime: "12:00" },
      { dayOfWeek: 1, startTime: "12:00", endTime: "15:00" },
    ),
    false,
  );
});

Deno.test("slotsOverlap — partial overlap conflicts", () => {
  assertEquals(
    slotsOverlap(
      { dayOfWeek: 1, startTime: "09:00", endTime: "12:00" },
      { dayOfWeek: 1, startTime: "11:00", endTime: "13:00" },
    ),
    true,
  );
});

Deno.test("slotsOverlap — fully contained conflicts", () => {
  assertEquals(
    slotsOverlap(
      { dayOfWeek: 1, startTime: "09:00", endTime: "17:00" },
      { dayOfWeek: 1, startTime: "10:00", endTime: "11:00" },
    ),
    true,
  );
});

Deno.test("slotsOverlap — identical ranges conflict", () => {
  assertEquals(
    slotsOverlap(
      { dayOfWeek: 3, startTime: "09:00", endTime: "10:00" },
      { dayOfWeek: 3, startTime: "09:00", endTime: "10:00" },
    ),
    true,
  );
});

Deno.test("slotsOverlap — zero-duration / inverted range treated as conflict", () => {
  assertEquals(
    slotsOverlap(
      { dayOfWeek: 1, startTime: "09:00", endTime: "09:00" },
      { dayOfWeek: 1, startTime: "08:00", endTime: "10:00" },
    ),
    true,
  );
  assertEquals(
    slotsOverlap(
      { dayOfWeek: 1, startTime: "10:00", endTime: "09:00" },
      { dayOfWeek: 1, startTime: "08:00", endTime: "08:30" },
    ),
    true,
  );
});

Deno.test("slotsOverlap — malformed time strings refuse safely", () => {
  // Better to be conservative and refuse than to silently allow an
  // overlap because we couldn't parse one side.
  assertEquals(
    slotsOverlap(
      { dayOfWeek: 1, startTime: "09:00", endTime: "12:00" },
      { dayOfWeek: 1, startTime: "garbage", endTime: "12:00" },
    ),
    true,
  );
});

Deno.test("slotsOverlap — tight non-overlap on the boundary", () => {
  assertEquals(
    slotsOverlap(
      { dayOfWeek: 4, startTime: "09:00", endTime: "09:30" },
      { dayOfWeek: 4, startTime: "09:30", endTime: "10:00" },
    ),
    false,
  );
});

Deno.test("slotsOverlap — symmetric: a vs b is the same as b vs a", () => {
  const a = { dayOfWeek: 2, startTime: "10:00", endTime: "11:00" };
  const b = { dayOfWeek: 2, startTime: "10:30", endTime: "11:30" };
  assertEquals(slotsOverlap(a, b), slotsOverlap(b, a));
});
