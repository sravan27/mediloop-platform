/**
 * Adherence PR 12 — adherenceRiskClassifier pure-function tests.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  classifyAdherenceRisk,
  isSevereByConsecutiveLowCycles,
  SEVERE_RISK_CONSECUTIVE_CYCLES,
  SEVERE_RISK_LOW_SCORE_THRESHOLD,
} from "../../../backend/modules/adherence/services/adherenceRiskClassifier.ts";

Deno.test("classifyAdherenceRisk — null → unscored", () => {
  assertEquals(classifyAdherenceRisk(null), "unscored");
});

Deno.test("classifyAdherenceRisk — NaN → unscored", () => {
  assertEquals(classifyAdherenceRisk(Number.NaN), "unscored");
});

Deno.test("classifyAdherenceRisk — 100 → green", () => {
  assertEquals(classifyAdherenceRisk(100), "green");
});

Deno.test("classifyAdherenceRisk — 80 boundary → green", () => {
  assertEquals(classifyAdherenceRisk(80), "green");
});

Deno.test("classifyAdherenceRisk — 79.99 → orange", () => {
  assertEquals(classifyAdherenceRisk(79.99), "orange");
});

Deno.test("classifyAdherenceRisk — 60 boundary → orange", () => {
  assertEquals(classifyAdherenceRisk(60), "orange");
});

Deno.test("classifyAdherenceRisk — 59.99 → red", () => {
  assertEquals(classifyAdherenceRisk(59.99), "red");
});

Deno.test("classifyAdherenceRisk — 0 → red", () => {
  assertEquals(classifyAdherenceRisk(0), "red");
});

Deno.test("isSevereByConsecutiveLowCycles — fires at threshold (2)", () => {
  assertEquals(
    isSevereByConsecutiveLowCycles(SEVERE_RISK_CONSECUTIVE_CYCLES),
    true,
  );
});

Deno.test("isSevereByConsecutiveLowCycles — does NOT fire at 1", () => {
  assertEquals(isSevereByConsecutiveLowCycles(1), false);
});

Deno.test("severe-risk threshold constants exposed for spec parity", () => {
  assertEquals(SEVERE_RISK_LOW_SCORE_THRESHOLD, 60);
  assertEquals(SEVERE_RISK_CONSECUTIVE_CYCLES, 2);
});
