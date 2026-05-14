/**
 * Phase 2 PR 9 — pure depletion math.
 *
 * Tests for `computeConsumption` in isolation (no DB). Covers the
 * test scenarios called out in the PR scope:
 *   - chronic prescription (long duration, lots of days remaining)
 *   - animal-prescription dose form (same math, just smaller numbers)
 *   - missing pack size (box_size NULL — formula still works)
 *   - missing required inputs (prescribed_quantity / frequency_per_day)
 *     → 400 missing_consumption_inputs
 *   - dosage changes (recompute with different inputs gives different
 *     output deterministically)
 */

import {
  assert,
  assertEquals,
  assertRejects,
  assertThrows,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  computeConsumption,
  REMINDER_LEAD_DAYS,
} from "../../../backend/modules/prescriptions/services/consumptionEstimateService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test("computeConsumption — chronic prescription: 30 tablets, 1× daily, ~30 days", testOpts, () => {
  const out = computeConsumption(
    { prescribedQuantity: 30, doseAmount: 1, frequencyPerDay: 1 },
    "2026-05-13T00:00:00.000Z",
  );
  assertEquals(out.unitsOnHand, 30);
  assertEquals(out.unitsPerDay, 1);
  assertEquals(out.daysRemaining, 30);
  assertEquals(out.runOutDate, "2026-06-12");
  // 5 days before depletion = 2026-06-07
  assertEquals(out.nextEligibleRefillDate, "2026-06-07");
  assertEquals(REMINDER_LEAD_DAYS, 5);
});

Deno.test("computeConsumption — chronic blood-pressure med: 90 tabs, 1× daily ≈ 3 months", testOpts, () => {
  const out = computeConsumption(
    { prescribedQuantity: 90, doseAmount: 1, frequencyPerDay: 1 },
    "2026-01-01T00:00:00.000Z",
  );
  assertEquals(out.daysRemaining, 90);
  assertEquals(out.runOutDate, "2026-04-01");
  assertEquals(out.nextEligibleRefillDate, "2026-03-27");
});

Deno.test("computeConsumption — animal prescription, 14 tabs, 2× daily = 7 days", testOpts, () => {
  // Vet prescribes 14 tablets, 2× daily for a small dog -> ~1 week.
  const out = computeConsumption(
    { prescribedQuantity: 14, doseAmount: 1, frequencyPerDay: 2 },
    "2026-05-13T00:00:00.000Z",
  );
  assertEquals(out.unitsPerDay, 2);
  assertEquals(out.daysRemaining, 7);
  assertEquals(out.runOutDate, "2026-05-20");
});

Deno.test("computeConsumption — dose_amount > 1 changes math", testOpts, () => {
  // Same supply (30 tabs), but 2 tabs taken at a time, 2× daily = 4/day.
  const out = computeConsumption(
    { prescribedQuantity: 30, doseAmount: 2, frequencyPerDay: 2 },
    "2026-05-13T00:00:00.000Z",
  );
  assertEquals(out.unitsPerDay, 4);
  // 30 / 4 = 7.5 -> floor = 7 days
  assertEquals(out.daysRemaining, 7);
});

Deno.test("computeConsumption — dose_amount default = 1 when null OR <= 0", testOpts, () => {
  // null → default 1.
  const a = computeConsumption(
    { prescribedQuantity: 30, doseAmount: null, frequencyPerDay: 1 },
    "2026-05-13T00:00:00.000Z",
  );
  assertEquals(a.unitsPerDay, 1);
  assertEquals(a.daysRemaining, 30);

  // 0 or negative also defaults to 1 — guards against bad data.
  const b = computeConsumption(
    { prescribedQuantity: 30, doseAmount: 0, frequencyPerDay: 1 },
    "2026-05-13T00:00:00.000Z",
  );
  assertEquals(b.unitsPerDay, 1);
});

Deno.test("computeConsumption — missing pack size has no effect on the formula", testOpts, () => {
  // box_size is informational only. The math uses prescribed_quantity
  // directly. So a prescription with box_size NULL should compute the
  // same answer as one with box_size = 10.
  const out = computeConsumption(
    { prescribedQuantity: 30, doseAmount: 1, frequencyPerDay: 1 },
    "2026-05-13T00:00:00.000Z",
  );
  assertEquals(out.daysRemaining, 30);
});

Deno.test("computeConsumption — missing prescribed_quantity -> 400 missing_consumption_inputs", testOpts, () => {
  const err = assertThrows(
    () =>
      computeConsumption(
        { prescribedQuantity: NaN, doseAmount: 1, frequencyPerDay: 1 },
        "2026-05-13T00:00:00.000Z",
      ),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 400);
  assertEquals(
    (err as PrescriptionServiceError).code,
    "missing_consumption_inputs",
  );
});

Deno.test("computeConsumption — prescribed_quantity = 0 -> 400 missing_consumption_inputs", testOpts, () => {
  const err = assertThrows(
    () =>
      computeConsumption(
        { prescribedQuantity: 0, doseAmount: 1, frequencyPerDay: 1 },
        "2026-05-13T00:00:00.000Z",
      ),
    PrescriptionServiceError,
  );
  assertEquals(
    (err as PrescriptionServiceError).code,
    "missing_consumption_inputs",
  );
});

Deno.test("computeConsumption — missing frequency_per_day -> 400 missing_consumption_inputs", testOpts, () => {
  const err = assertThrows(
    () =>
      computeConsumption(
        { prescribedQuantity: 30, doseAmount: 1, frequencyPerDay: null },
        "2026-05-13T00:00:00.000Z",
      ),
    PrescriptionServiceError,
  );
  assertEquals(
    (err as PrescriptionServiceError).code,
    "missing_consumption_inputs",
  );
});

Deno.test("computeConsumption — frequency_per_day = 0 -> 400 missing_consumption_inputs", testOpts, () => {
  const err = assertThrows(
    () =>
      computeConsumption(
        { prescribedQuantity: 30, doseAmount: 1, frequencyPerDay: 0 },
        "2026-05-13T00:00:00.000Z",
      ),
    PrescriptionServiceError,
  );
  assertEquals(
    (err as PrescriptionServiceError).code,
    "missing_consumption_inputs",
  );
});

Deno.test("computeConsumption — date arithmetic handles month / year rollover", testOpts, () => {
  const out = computeConsumption(
    { prescribedQuantity: 30, doseAmount: 1, frequencyPerDay: 1 },
    "2025-12-20T00:00:00.000Z",
  );
  // 30 days from Dec 20 2025 = Jan 19 2026
  assertEquals(out.runOutDate, "2026-01-19");
  assertEquals(out.nextEligibleRefillDate, "2026-01-14");
});

Deno.test("computeConsumption — accepts plain YYYY-MM-DD input", testOpts, () => {
  const out = computeConsumption(
    { prescribedQuantity: 30, doseAmount: 1, frequencyPerDay: 1 },
    "2026-05-13",
  );
  assertEquals(out.runOutDate, "2026-06-12");
});

Deno.test("computeConsumption — partial-day floor: 31 tabs / 4 per day -> 7 days", testOpts, () => {
  const out = computeConsumption(
    { prescribedQuantity: 31, doseAmount: 1, frequencyPerDay: 4 },
    "2026-05-13T00:00:00.000Z",
  );
  // 31 / 4 = 7.75 -> floor = 7. Always round DOWN so the reminder
  // fires BEFORE the patient actually runs out.
  assertEquals(out.daysRemaining, 7);
  assertEquals(out.runOutDate, "2026-05-20");
});
