/**
 * Adherence PR 12 — depletionCalculator pure-function tests.
 *
 * Coverage:
 *   - happy-path depletion math (dose_amount × frequency).
 *   - default `dose_amount = 1` when missing.
 *   - missing `prescribed_quantity` → unscored.
 *   - missing `frequency_per_day` → unscored.
 *   - non-positive inputs → unscored.
 *   - PRN flag short-circuits BEFORE the inputs are checked.
 *   - reminder buffer is subtracted from the run-out date.
 *   - buffer clamped to non-negative.
 *   - `daysBetweenIso` handles forwards + backwards spans.
 *   - `addDaysIso` rolls month/year boundaries.
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  addDaysIso,
  computeDepletion,
  daysBetweenIso,
  todayIsoUtc,
} from "../../../backend/modules/adherence/services/depletionCalculator.ts";

Deno.test("computeDepletion — happy path: 30 tablets, 1×/day, buffer 6 → empty in 30 days, remind on day 24", () => {
  const r = computeDepletion(
    { prescribedQuantity: 30, doseAmount: 1, frequencyPerDay: 1 },
    "2026-01-01",
    6,
  );
  assertEquals(r.unscoredReason, null);
  assertEquals(r.estimatedDaysSupply, 30);
  assertEquals(r.unitsPerDay, 1);
  assertEquals(r.unitsOnHand, 30);
  assertEquals(r.estimatedEmptyDate, "2026-01-31");
  assertEquals(r.nextEligibleRefillDate, "2026-01-25");
});

Deno.test("computeDepletion — missing doseAmount defaults to 1", () => {
  const r = computeDepletion(
    { prescribedQuantity: 60, doseAmount: null, frequencyPerDay: 2 },
    "2026-01-01",
    5,
  );
  assertEquals(r.unitsPerDay, 2);
  assertEquals(r.estimatedDaysSupply, 30);
});

Deno.test("computeDepletion — missing prescribedQuantity is unscored", () => {
  const r = computeDepletion(
    { prescribedQuantity: 0, doseAmount: 1, frequencyPerDay: 1 },
    "2026-01-01",
    5,
  );
  assertEquals(r.unscoredReason, "missing_consumption_inputs");
  assertEquals(r.estimatedEmptyDate, null);
});

Deno.test("computeDepletion — missing frequencyPerDay is unscored", () => {
  const r = computeDepletion(
    { prescribedQuantity: 30, doseAmount: 1, frequencyPerDay: null },
    "2026-01-01",
    5,
  );
  assertEquals(r.unscoredReason, "missing_consumption_inputs");
});

Deno.test("computeDepletion — PRN flag overrides everything else", () => {
  const r = computeDepletion(
    {
      prescribedQuantity: 30,
      doseAmount: 1,
      frequencyPerDay: 1,
      isPrn: true,
    },
    "2026-01-01",
    5,
  );
  assertEquals(r.unscoredReason, "prn_medication");
  assertEquals(r.unitsPerDay, null);
  assertEquals(r.estimatedEmptyDate, null);
});

Deno.test("computeDepletion — boxSize is echoed but never folded into the math", () => {
  const r = computeDepletion(
    {
      prescribedQuantity: 30,
      doseAmount: 1,
      frequencyPerDay: 1,
      boxSize: 10,
    },
    "2026-01-01",
    5,
  );
  assertEquals(r.boxSize, 10);
  assertEquals(r.estimatedDaysSupply, 30);
});

Deno.test("computeDepletion — negative reminder buffer is clamped to zero", () => {
  const r = computeDepletion(
    { prescribedQuantity: 30, doseAmount: 1, frequencyPerDay: 1 },
    "2026-01-01",
    -10,
  );
  // -10 → 0; remind on the empty date.
  assertEquals(r.nextEligibleRefillDate, r.estimatedEmptyDate);
});

Deno.test("computeDepletion — half-tablet twice a day = 30 tablets last 30 days", () => {
  const r = computeDepletion(
    { prescribedQuantity: 30, doseAmount: 0.5, frequencyPerDay: 2 },
    "2026-01-01",
    0,
  );
  assertEquals(r.unitsPerDay, 1);
  assertEquals(r.estimatedDaysSupply, 30);
});

Deno.test("daysBetweenIso — forward span", () => {
  assertEquals(daysBetweenIso("2026-01-01", "2026-01-31"), 30);
});

Deno.test("daysBetweenIso — backward span is negative", () => {
  assertEquals(daysBetweenIso("2026-01-31", "2026-01-01"), -30);
});

Deno.test("daysBetweenIso — crosses month boundary", () => {
  assertEquals(daysBetweenIso("2026-01-30", "2026-02-02"), 3);
});

Deno.test("addDaysIso — rolls month boundary", () => {
  assertEquals(addDaysIso("2026-01-30", 5), "2026-02-04");
});

Deno.test("addDaysIso — rolls year boundary", () => {
  assertEquals(addDaysIso("2026-12-30", 3), "2027-01-02");
});

Deno.test("todayIsoUtc — formats UTC as YYYY-MM-DD", () => {
  const out = todayIsoUtc(new Date(Date.UTC(2026, 4, 13, 23, 59, 59)));
  assertEquals(out, "2026-05-13");
});

Deno.test("computeDepletion — accepts ISO timestamp as dispensedAt (slices date)", () => {
  const r = computeDepletion(
    { prescribedQuantity: 30, doseAmount: 1, frequencyPerDay: 1 },
    "2026-01-01T12:34:56Z",
    5,
  );
  assert(r.estimatedEmptyDate?.startsWith("2026-"));
});
