/**
 * refillCompletionScorer — Phase B (spec §6).
 *
 *   score = completed_refills / expected_refills
 *
 * "Completed" is the key definition (§6.3):
 *
 *   A refill counts as completed only after `delivery.completed` OR
 *   pharmacy pickup confirmed. Not approved, not assembled, not
 *   awaiting payment.
 *
 * In Phase B the engine resolves "completed" from
 * `refill_requests.status = 'fulfilled'` (which is set by the
 * `delivery.completed` handler today). When more granular pickup
 * tracking lands later, the engine can swap in a more accurate
 * lookup without rewriting this scorer.
 */

export interface RefillCompletionInputs {
  completedRefills: number;
  expectedRefills: number;
}

export interface RefillCompletionResult {
  completedRefills: number;
  expectedRefills: number;
  /** percent, [0, 100]. */
  rawScore: number;
  /** Same as raw — completion already lives in [0, 100]. */
  normalisedScore: number;
}

export function scoreRefillCompletion(
  inputs: RefillCompletionInputs,
): RefillCompletionResult | null {
  const completed = inputs.completedRefills;
  const expected = inputs.expectedRefills;
  if (!Number.isFinite(completed) || completed < 0) return null;
  if (!Number.isFinite(expected) || expected <= 0) return null;

  const ratio = Math.min(1, completed / expected);
  const pct = ratio * 100;

  return {
    completedRefills: completed,
    expectedRefills: expected,
    rawScore: round2(pct),
    normalisedScore: round2(pct),
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
