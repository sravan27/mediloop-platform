/**
 * Adherence PR 12 — refillTimingScorer pure-function tests.
 *
 * Verifies the classification bands from spec §5.3 and the
 * normalisation strategy (100% credit for the 80-120 normal band,
 * symmetric linear penalty outside).
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { scoreRefillTiming } from "../../../backend/modules/adherence/services/refillTimingScorer.ts";

Deno.test("scoreRefillTiming — 30/30 perfect → normalised 100, classification 'normal'", () => {
  const r = scoreRefillTiming({
    expectedDaysSupply: 30,
    actualDaysBetweenRefills: 30,
  })!;
  assertEquals(r.rawScore, 100);
  assertEquals(r.normalisedScore, 100);
  assertEquals(r.classification, "normal");
});

Deno.test("scoreRefillTiming — 30/45 late → 67% raw, classification 'possible_underuse'", () => {
  const r = scoreRefillTiming({
    expectedDaysSupply: 30,
    actualDaysBetweenRefills: 45,
  })!;
  assertEquals(Math.round(r.rawScore), 67);
  assertEquals(r.classification, "possible_underuse");
});

Deno.test("scoreRefillTiming — 30/60 severely late → 50% raw, classification 'high_adherence_risk'", () => {
  const r = scoreRefillTiming({
    expectedDaysSupply: 30,
    actualDaysBetweenRefills: 60,
  })!;
  assertEquals(r.rawScore, 50);
  assertEquals(r.classification, "high_adherence_risk");
});

Deno.test("scoreRefillTiming — 30/20 early → 150% raw, classification 'significant_anomaly'", () => {
  const r = scoreRefillTiming({
    expectedDaysSupply: 30,
    actualDaysBetweenRefills: 20,
  })!;
  assertEquals(r.rawScore, 150);
  assertEquals(r.classification, "significant_anomaly");
});

Deno.test("scoreRefillTiming — 30/25 = 120% → still normal", () => {
  const r = scoreRefillTiming({
    expectedDaysSupply: 30,
    actualDaysBetweenRefills: 25,
  })!;
  assertEquals(r.rawScore, 120);
  assertEquals(r.classification, "normal");
});

Deno.test("scoreRefillTiming — 30/24 = 125% → possible_early_overuse", () => {
  const r = scoreRefillTiming({
    expectedDaysSupply: 30,
    actualDaysBetweenRefills: 24,
  })!;
  assertEquals(r.rawScore, 125);
  assertEquals(r.classification, "possible_early_overuse");
});

Deno.test("scoreRefillTiming — over-use is normalised down (symmetry test)", () => {
  // 150% → normalisedScore (200-150)/80 * 100 = 62.5
  const r = scoreRefillTiming({
    expectedDaysSupply: 30,
    actualDaysBetweenRefills: 20,
  })!;
  assertEquals(r.normalisedScore, 62.5);
});

Deno.test("scoreRefillTiming — under-use normalisation linear from 0", () => {
  // 50% → (50 / 80) * 100 = 62.5
  const r = scoreRefillTiming({
    expectedDaysSupply: 30,
    actualDaysBetweenRefills: 60,
  })!;
  assertEquals(r.normalisedScore, 62.5);
});

Deno.test("scoreRefillTiming — clamped at 200% raw for absurd over-use", () => {
  const r = scoreRefillTiming({
    expectedDaysSupply: 30,
    actualDaysBetweenRefills: 5,
  })!;
  assertEquals(r.rawScore, 200);
  assertEquals(r.normalisedScore, 0);
});

Deno.test("scoreRefillTiming — invalid inputs return null", () => {
  assertEquals(
    scoreRefillTiming({ expectedDaysSupply: 0, actualDaysBetweenRefills: 30 }),
    null,
  );
  assertEquals(
    scoreRefillTiming({ expectedDaysSupply: 30, actualDaysBetweenRefills: 0 }),
    null,
  );
  assertEquals(
    scoreRefillTiming({
      expectedDaysSupply: NaN,
      actualDaysBetweenRefills: 30,
    }),
    null,
  );
});
