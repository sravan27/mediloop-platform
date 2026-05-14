/**
 * Adherence PR 12 — adherenceScoreCalculator pure-function tests.
 *
 * The headline behaviour: when only `timing` and `completion` are
 * present (Phase B), the weights renormalise from
 * 0.50 : 0.25 : 0.15 : 0.10  →  0.6667 : 0.3333.
 *
 * Coverage:
 *   - Phase B renormalisation (timing only / completion only / both).
 *   - All four components present → un-renormalised spec weights.
 *   - All inputs null → score null, componentsPresent empty.
 *   - 0 score is still "present" (not treated as missing).
 *   - Output is clamped to [0, 100].
 *   - `buildComponentsJson` packages the per-component data + weights.
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildComponentsJson,
  computeAdherenceScore,
  SPEC_WEIGHTS,
} from "../../../backend/modules/adherence/services/adherenceScoreCalculator.ts";

Deno.test("computeAdherenceScore — timing+completion renormalises to 0.6667/0.3333", () => {
  const out = computeAdherenceScore({ timing: 90, completion: 60 });
  // 90 * 0.6667 + 60 * 0.3333 = 60 + 20 = 80
  assertEquals(out.score, 80);
  assertEquals(out.componentsPresent, ["timing", "completion"]);
  assertEquals(out.weightsApplied.timing, 0.6667);
  assertEquals(out.weightsApplied.completion, 0.3333);
});

Deno.test("computeAdherenceScore — only timing present → 100% of that component's weight", () => {
  const out = computeAdherenceScore({ timing: 75 });
  assertEquals(out.score, 75);
  assertEquals(out.componentsPresent, ["timing"]);
  assertEquals(out.weightsApplied.timing, 1);
});

Deno.test("computeAdherenceScore — only completion present", () => {
  const out = computeAdherenceScore({ completion: 50 });
  assertEquals(out.score, 50);
  assertEquals(out.componentsPresent, ["completion"]);
});

Deno.test("computeAdherenceScore — all four components present → un-renormalised", () => {
  const out = computeAdherenceScore({
    timing: 100,
    completion: 100,
    dose_confirmation: 100,
    clinical_signal: 100,
  });
  assertEquals(out.score, 100);
  assertEquals(out.componentsPresent.length, 4);
  // Sum to ~1.0 unchanged from the spec.
  const sum = Object.values(out.weightsApplied).reduce((a, b) => a + b, 0);
  assert(Math.abs(sum - 1) < 1e-9);
  assertEquals(out.weightsApplied.timing, SPEC_WEIGHTS.timing);
});

Deno.test("computeAdherenceScore — no inputs → null score, empty componentsPresent", () => {
  const out = computeAdherenceScore({});
  assertEquals(out.score, null);
  assertEquals(out.componentsPresent, []);
});

Deno.test("computeAdherenceScore — score of 0 is still counted as present", () => {
  const out = computeAdherenceScore({ timing: 0, completion: 90 });
  // 0 * 0.6667 + 90 * 0.3333 = 30
  assertEquals(out.score, 30);
  assertEquals(out.componentsPresent, ["timing", "completion"]);
});

Deno.test("computeAdherenceScore — non-finite inputs are ignored", () => {
  const out = computeAdherenceScore({
    timing: 80,
    completion: Number.NaN,
  });
  assertEquals(out.componentsPresent, ["timing"]);
  assertEquals(out.score, 80);
});

Deno.test("computeAdherenceScore — clamps to [0, 100]", () => {
  const out = computeAdherenceScore({ timing: 250, completion: 250 });
  assertEquals(out.score, 100);
});

Deno.test("buildComponentsJson — packages per-component bag + applied weights", () => {
  const aggregate = computeAdherenceScore({ timing: 90, completion: 60 });
  const bag = buildComponentsJson({
    timing: {
      expectedDaysSupply: 30,
      actualDaysBetweenRefills: 32,
      ratio: 0.9375,
      rawScore: 93.75,
      normalisedScore: 90,
      classification: "normal",
    },
    completion: {
      completedRefills: 6,
      expectedRefills: 10,
      rawScore: 60,
      normalisedScore: 60,
    },
    aggregate,
  });
  assertEquals(bag.componentsPresent, ["timing", "completion"]);
  assertEquals(bag.components.timing?.expectedDaysSupply, 30);
  assertEquals(bag.components.completion?.completedRefills, 6);
  assertEquals(bag.weightsApplied.timing, 0.6667);
});

Deno.test("buildComponentsJson — surfaces unscoredReason when present", () => {
  const aggregate = computeAdherenceScore({});
  const bag = buildComponentsJson({
    aggregate,
    unscoredReason: "no_completed_cycle",
  });
  assertEquals(bag.unscoredReason, "no_completed_cycle");
  assertEquals(bag.componentsPresent, []);
});
