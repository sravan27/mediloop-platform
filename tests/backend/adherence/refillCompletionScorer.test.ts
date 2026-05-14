/**
 * Adherence PR 12 — refillCompletionScorer pure-function tests.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { scoreRefillCompletion } from "../../../backend/modules/adherence/services/refillCompletionScorer.ts";

Deno.test("scoreRefillCompletion — 8 / 10 = 80%", () => {
  const r = scoreRefillCompletion({
    completedRefills: 8,
    expectedRefills: 10,
  })!;
  assertEquals(r.rawScore, 80);
  assertEquals(r.normalisedScore, 80);
});

Deno.test("scoreRefillCompletion — 0 / 5 = 0%", () => {
  const r = scoreRefillCompletion({
    completedRefills: 0,
    expectedRefills: 5,
  })!;
  assertEquals(r.rawScore, 0);
});

Deno.test("scoreRefillCompletion — 5 / 5 = 100%", () => {
  const r = scoreRefillCompletion({
    completedRefills: 5,
    expectedRefills: 5,
  })!;
  assertEquals(r.rawScore, 100);
});

Deno.test("scoreRefillCompletion — over-completion clamps to 100", () => {
  // Patient picked up an early refill — would-be 120% caps at 100.
  const r = scoreRefillCompletion({
    completedRefills: 6,
    expectedRefills: 5,
  })!;
  assertEquals(r.rawScore, 100);
});

Deno.test("scoreRefillCompletion — invalid inputs return null", () => {
  assertEquals(
    scoreRefillCompletion({ completedRefills: -1, expectedRefills: 5 }),
    null,
  );
  assertEquals(
    scoreRefillCompletion({ completedRefills: 1, expectedRefills: 0 }),
    null,
  );
});
