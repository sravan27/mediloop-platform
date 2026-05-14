/**
 * adherenceScoreCalculator — Phase B (spec §10) with Choice 1.A
 * renormalisation.
 *
 * Spec formula:
 *
 *   adherence_score =
 *     0.50 * refill_timing_score
 *   + 0.25 * refill_completion_score
 *   + 0.15 * dose_confirmation_score
 *   + 0.10 * clinical_signal_score
 *
 * Phase B intentionally measures only the first two components.
 * Choice 1.A says we MUST NOT pretend the others are zero — we
 * renormalise the weights of present components so they sum to 1.0
 * and surface `componentsPresent` for the doctor UI to label the
 * snapshot as "score based on refill behaviour only".
 *
 * Renormalised weights for the Phase B `['timing', 'completion']`
 * pair are therefore:
 *
 *   timing     = 0.50 / 0.75 = 0.6667
 *   completion = 0.25 / 0.75 = 0.3333
 *
 * The function is generic enough that Phase C (adding
 * `dose_confirmation`) and Phase D (adding `clinical_signal`)
 * activate themselves automatically when the caller supplies the
 * corresponding score.
 */

import type {
  AdherenceComponentKey,
  AdherenceComponentsJson,
} from "../types/index.ts";

/** Spec §10.1 weights, in [0, 1]. */
export const SPEC_WEIGHTS: Readonly<Record<AdherenceComponentKey, number>> = {
  timing: 0.50,
  completion: 0.25,
  dose_confirmation: 0.15,
  clinical_signal: 0.10,
};

export interface ComponentScoreInputs {
  timing?: number | null;
  completion?: number | null;
  dose_confirmation?: number | null;
  clinical_signal?: number | null;
}

export interface AggregateAdherenceScore {
  /** Aggregate in [0, 100], or null when no component scores were supplied. */
  score: number | null;
  componentsPresent: AdherenceComponentKey[];
  weightsApplied: Partial<Record<AdherenceComponentKey, number>>;
}

/**
 * Compute the renormalised aggregate score from per-component scores.
 *
 * A component is considered "present" iff its input is a finite number
 * (NOT just truthy — a score of `0` is still a valid signal).
 */
export function computeAdherenceScore(
  inputs: ComponentScoreInputs,
): AggregateAdherenceScore {
  const present: AdherenceComponentKey[] = [];
  let weightSum = 0;

  (Object.keys(SPEC_WEIGHTS) as AdherenceComponentKey[]).forEach((key) => {
    const v = inputs[key];
    if (typeof v === "number" && Number.isFinite(v)) {
      present.push(key);
      weightSum += SPEC_WEIGHTS[key];
    }
  });

  if (present.length === 0 || weightSum === 0) {
    return {
      score: null,
      componentsPresent: [],
      weightsApplied: {},
    };
  }

  const renormalised: Partial<Record<AdherenceComponentKey, number>> = {};
  let weighted = 0;
  for (const key of present) {
    const w = SPEC_WEIGHTS[key] / weightSum;
    renormalised[key] = round4(w);
    weighted += (inputs[key] as number) * w;
  }

  return {
    score: round2(clamp(weighted, 0, 100)),
    componentsPresent: present,
    weightsApplied: renormalised,
  };
}

/**
 * Helper for the engine: build the `components_json` explainability
 * bag from the per-component result objects.
 */
export function buildComponentsJson(args: {
  timing?: AdherenceComponentsJson["components"]["timing"] | null;
  completion?: AdherenceComponentsJson["components"]["completion"] | null;
  doseConfirmation?:
    | AdherenceComponentsJson["components"]["dose_confirmation"]
    | null;
  unscoredReason?: AdherenceComponentsJson["unscoredReason"];
  aggregate: AggregateAdherenceScore;
}): AdherenceComponentsJson {
  const components: AdherenceComponentsJson["components"] = {};
  if (args.timing) components.timing = args.timing;
  if (args.completion) components.completion = args.completion;
  if (args.doseConfirmation) components.dose_confirmation = args.doseConfirmation;

  const out: AdherenceComponentsJson = {
    componentsPresent: args.aggregate.componentsPresent,
    components,
    weightsApplied: args.aggregate.weightsApplied,
  };
  if (args.unscoredReason) out.unscoredReason = args.unscoredReason;
  return out;
}

function clamp(n: number, lo: number, hi: number): number {
  if (n < lo) return lo;
  if (n > hi) return hi;
  return n;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}
