/**
 * refillTimingScorer — Phase B (spec §5).
 *
 * Pure math.
 *
 *   score = expected_days_supply / actual_days_between_refills
 *
 * The result is multiplied by 100 and clamped to the [0, 200] band
 * so the explainability bag can carry the >100 cases the spec
 * defines ("121–140 — possible early overuse", ">140 — significant
 * anomaly").
 *
 * Classification table (spec §5.3, applied to the un-clamped
 * percentage):
 *
 *   80–120  normal
 *   60–79   possible_underuse
 *   <60     high_adherence_risk
 *   121–140 possible_early_overuse
 *   >140    significant_anomaly
 *
 * For the renormalised aggregate score we clamp to [0, 100]: both
 * "underuse" (low ratio) and "overuse" (high ratio) reduce trust in
 * the adherence signal, but Phase B doesn't yet emit different
 * downstream events for them.
 */

export interface RefillTimingInputs {
  expectedDaysSupply: number;
  actualDaysBetweenRefills: number;
}

export type RefillTimingClassification =
  | "normal"
  | "possible_underuse"
  | "high_adherence_risk"
  | "possible_early_overuse"
  | "significant_anomaly";

export interface RefillTimingResult {
  expectedDaysSupply: number;
  actualDaysBetweenRefills: number;
  ratio: number;
  /** percent, clamped to [0, 200] for the explainability bag. */
  rawScore: number;
  /** Score folded into the renormalised aggregate, [0, 100]. */
  normalisedScore: number;
  classification: RefillTimingClassification;
}

export function scoreRefillTiming(
  inputs: RefillTimingInputs,
): RefillTimingResult | null {
  const expected = inputs.expectedDaysSupply;
  const actual = inputs.actualDaysBetweenRefills;
  if (!Number.isFinite(expected) || expected <= 0) return null;
  if (!Number.isFinite(actual) || actual <= 0) return null;

  const ratio = expected / actual;
  const pct = ratio * 100;
  const rawScore = clamp(pct, 0, 200);

  // Normalisation strategy:
  //   - 80-120%  → flat 100 (treat normal as full credit)
  //   - <80%     → linear: 0..80% maps to 0..100 (under-use penalty)
  //   - >120%    → mirror penalty: 120..200% maps to 100..0 (over-use)
  // This keeps the aggregate score honest at both extremes without
  // claiming the model can distinguish "patient saved a few pills"
  // from "patient ran out early" — both reduce trust.
  let normalised: number;
  if (pct >= 80 && pct <= 120) {
    normalised = 100;
  } else if (pct < 80) {
    normalised = clamp((pct / 80) * 100, 0, 100);
  } else {
    normalised = clamp(((200 - pct) / 80) * 100, 0, 100);
  }

  return {
    expectedDaysSupply: expected,
    actualDaysBetweenRefills: actual,
    ratio,
    rawScore: round2(rawScore),
    normalisedScore: round2(normalised),
    classification: classify(pct),
  };
}

function classify(pct: number): RefillTimingClassification {
  if (pct < 60) return "high_adherence_risk";
  if (pct < 80) return "possible_underuse";
  if (pct <= 120) return "normal";
  if (pct <= 140) return "possible_early_overuse";
  return "significant_anomaly";
}

function clamp(n: number, lo: number, hi: number): number {
  if (n < lo) return lo;
  if (n > hi) return hi;
  return n;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
