/**
 * Refill scheduling foundation — pure calculation tests.
 */

import { assertEquals, assertExists } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  calculateMedicationRunOutDate,
  calculateNextRefillDueDate,
  computeRefillSchedulingHint,
  determineReminderWindow,
  estimateDailyConsumptionFromStructuredDosage,
} from "../../../backend/modules/prescriptions/scheduling/refillScheduling.ts";
import { parseStructuredDosage } from "../../../backend/modules/prescriptions/dosage/structuredDosage.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test("daily_count — high confidence run-out and next refill due", testOpts, () => {
  const structured = parseStructuredDosage({
    dose: { quantity: 1, unit: "tablet" },
    frequency: { type: "daily_count", count: 2 },
  }).value!;
  const hint = computeRefillSchedulingHint({
    prescribedQuantity: 60,
    structuredDosage: structured,
    anchorDate: "2026-05-01",
    boxSize: 30,
    reminderBufferDays: 5,
  });
  assertEquals(hint.confidence, "high");
  assertEquals(hint.manualReviewRequired, false);
  assertEquals(hint.estimatedRunOutDate, "2026-05-31");
  assertEquals(hint.nextRefillDueDate, "2026-05-26");
  assertEquals(hint.daysSupply, 30);
  assertEquals(hint.reasonCodes.includes("daily_count_schedule"), true);
});

Deno.test("interval — high confidence (every 8 hours)", testOpts, () => {
  const structured = parseStructuredDosage({
    dose: { quantity: 1, unit: "tablet" },
    frequency: { type: "interval", every: 8, unit: "hour" },
  }).value!;
  const daily = estimateDailyConsumptionFromStructuredDosage({
    structuredDosage: structured,
  });
  assertEquals(daily.confidence, "high");
  assertEquals(daily.reasonCodes.includes("interval_schedule"), true);
  assertExists(daily.unitsPerDay);
});

Deno.test("weekly_pattern — medium confidence average daily rate", testOpts, () => {
  const structured = {
    schemaVersion: 1 as const,
    frequency: {
      type: "weekly_pattern" as const,
      days: [{ dayOfWeek: 1, doses: 2 }, { dayOfWeek: 4, doses: 2 }],
    },
  };
  const daily = estimateDailyConsumptionFromStructuredDosage({
    structuredDosage: structured,
  });
  assertEquals(daily.confidence, "medium");
  assertEquals(daily.manualReviewRequired, false);
  assertEquals(daily.reasonCodes.includes("weekly_pattern_average"), true);
  assertExists(daily.unitsPerDay);
});

Deno.test("PRN — manual_review, no dates", testOpts, () => {
  const structured = parseStructuredDosage({
    frequency: { type: "prn", reason: "pain" },
  }).value!;
  const hint = computeRefillSchedulingHint({
    prescribedQuantity: 30,
    structuredDosage: structured,
    anchorDate: "2026-05-01",
    boxSize: 28,
  });
  assertEquals(hint.confidence, "manual_review");
  assertEquals(hint.manualReviewRequired, true);
  assertEquals(hint.nextRefillDueDate, null);
  assertEquals(hint.reasonCodes.includes("prn_not_schedulable"), true);
});

Deno.test("cyclic without inner schedule — manual_review", testOpts, () => {
  const structured = parseStructuredDosage({
    frequency: { type: "cyclic", activeDays: 21, pauseDays: 7 },
  }).value!;
  const hint = computeRefillSchedulingHint({
    prescribedQuantity: 30,
    structuredDosage: structured,
    anchorDate: "2026-05-01",
  });
  assertEquals(hint.manualReviewRequired, true);
  assertEquals(hint.reasonCodes.includes("cyclic_no_inner_schedule"), true);
});

Deno.test("cyclic with daily inner schedule — medium estimate", testOpts, () => {
  const structured = parseStructuredDosage({
    dose: { quantity: 1, unit: "tablet" },
    frequency: {
      type: "cyclic",
      activeDays: 21,
      pauseDays: 7,
      activeSchedule: { type: "daily_count", count: 1 },
    },
  }).value!;
  const hint = computeRefillSchedulingHint({
    prescribedQuantity: 28,
    structuredDosage: structured,
    anchorDate: "2026-05-01",
    boxSize: 28,
  });
  assertEquals(hint.confidence, "medium");
  assertEquals(hint.manualReviewRequired, false);
  assertExists(hint.estimatedRunOutDate);
  assertEquals(hint.reasonCodes.includes("cyclic_average_schedule"), true);
});

Deno.test("missing package size — low confidence when otherwise computable", testOpts, () => {
  const structured = parseStructuredDosage({
    dose: { quantity: 1, unit: "tablet" },
    frequency: { type: "daily_count", count: 1 },
  }).value!;
  const hint = computeRefillSchedulingHint({
    prescribedQuantity: 30,
    structuredDosage: structured,
    anchorDate: "2026-05-01",
    boxSize: null,
  });
  assertEquals(hint.confidence, "low");
  assertEquals(hint.reasonCodes.includes("missing_package_size"), true);
  assertExists(hint.estimatedRunOutDate);
});

Deno.test("calculateNextRefillDueDate matches run-out minus buffer", testOpts, () => {
  const due = calculateNextRefillDueDate({
    anchorDate: "2026-05-01",
    unitsOnHand: 30,
    unitsPerDay: 1,
    reminderBufferDays: 5,
  });
  assertEquals(due, "2026-05-26");
  const runOut = calculateMedicationRunOutDate({
    anchorDate: "2026-05-01",
    unitsOnHand: 30,
    unitsPerDay: 1,
  });
  assertEquals(runOut?.estimatedRunOutDate, "2026-05-31");
  const window = determineReminderWindow({
    estimatedRunOutDate: "2026-05-31",
    reminderBufferDays: 5,
  });
  assertEquals(window.nextRefillDueDate, "2026-05-26");
});

Deno.test("existing consumption math unchanged — aligns with computeConsumption", testOpts, () => {
  const structured = parseStructuredDosage({
    dose: { quantity: 1, unit: "tablet" },
    frequency: { type: "daily_count", count: 1 },
  }).value!;
  const hint = computeRefillSchedulingHint({
    prescribedQuantity: 30,
    structuredDosage: structured,
    anchorDate: "2026-05-01",
    boxSize: 30,
    reminderBufferDays: 5,
  });
  assertEquals(hint.estimatedRunOutDate, "2026-05-31");
  assertEquals(hint.nextRefillDueDate, "2026-05-26");
});

Deno.test("cycle interval surfaces nextCycleEligibleDate without changing consumption due", testOpts, () => {
  const structured = parseStructuredDosage({
    frequency: { type: "daily_count", count: 1 },
  }).value!;
  const hint = computeRefillSchedulingHint({
    prescribedQuantity: 90,
    structuredDosage: structured,
    anchorDate: "2026-05-01",
    cycleType: "days_supply",
    cycleDays: 30,
    boxSize: 30,
  });
  assertEquals(hint.nextCycleEligibleDate, "2026-05-31");
  assertEquals(hint.reasonCodes.includes("cycle_interval_applied"), true);
});
