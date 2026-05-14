/**
 * adherenceRiskClassifier — Phase B (spec §10.2 / §10.3).
 *
 * Maps a numeric adherence_score to a four-state risk level:
 *
 *   green     score >= 80
 *   orange    score >= 60
 *   red       score <  60
 *   unscored  score is null OR plan is PRN / new
 *
 * The "unscored" state is what keeps the spec's "never assume
 * adherence" principle (§1.1) safe — a brand-new plan that has no
 * actual data yet is NOT painted red.
 */

import type { AdherenceRiskLevel } from "../types/index.ts";

export function classifyAdherenceRisk(
  score: number | null,
): AdherenceRiskLevel {
  if (score == null || !Number.isFinite(score)) return "unscored";
  if (score >= 80) return "green";
  if (score >= 60) return "orange";
  return "red";
}

/**
 * Severe-risk rule (§11.2) — used by the engine to flip
 * `severe_risk_triggered`. Two trigger paths:
 *
 *   - `adherence_score < 60 for 2 consecutive cycles`
 *   - `refill delayed > 14 days` (delegated to the engine; this
 *     classifier only handles the score-based path)
 *
 * Returns true when the CURRENT (about-to-be-inserted) snapshot
 * would push the running counter to 2 or more. The counter itself
 * is computed by the engine; this helper exists so the classifier
 * and the threshold live in the same file.
 */
export const SEVERE_RISK_CONSECUTIVE_CYCLES = 2;
export const SEVERE_RISK_LOW_SCORE_THRESHOLD = 60;

export function isSevereByConsecutiveLowCycles(
  consecutiveLowCycles: number,
): boolean {
  return consecutiveLowCycles >= SEVERE_RISK_CONSECUTIVE_CYCLES;
}
