/**
 * refillBufferResolver — Phase B (§2.2 of the adherence spec).
 *
 * Replaces the old hard-coded `REMINDER_LEAD_DAYS = 5` with the
 * dynamic formula from §2.2:
 *
 *   reminder_buffer_days =
 *     max(
 *       global_minimum_buffer_days,
 *       doctor_approval_buffer_days
 *         + pharmacy_preparation_buffer_days
 *         + delivery_buffer_days
 *         + safety_margin_days
 *     )
 *
 * Resolution order:
 *
 *   1. If the matching `medication_refill_policy` row sets
 *      `reminder_buffer_days` directly, that value wins outright
 *      (it represents a clinical override of the whole formula —
 *      e.g. cold-chain medications that ship through a special
 *      distributor with a 10-day pre-order requirement).
 *   2. Otherwise the sub-day-counts on the row replace the matching
 *      defaults; missing sub-day-counts fall back to the spec's §2.3
 *      defaults; and the formula above is applied.
 *   3. `is_controlled_substance` / `is_cold_chain` flags on the row
 *      bump the resolved buffer by `CONTROLLED_BUMP_DAYS` /
 *      `COLD_CHAIN_BUMP_DAYS` respectively ONLY when neither an
 *      explicit `reminder_buffer_days` nor a sub-day override is set.
 *      (We don't pile bumps on top of an explicit override — the
 *      override is presumed deliberate.)
 *
 * This module is pure: it accepts an already-loaded
 * `MedicationRefillPolicy` (or `null`) so unit tests can hammer it
 * without a database.
 */

import type {
  MedicationRefillPolicy,
  ResolvedRefillBuffer,
} from "../types/index.ts";

/** Defaults per spec §2.3 — exported so tests + admin UIs can show them. */
export const DEFAULT_BUFFER = {
  globalMinimumBufferDays: 5,
  doctorApprovalBufferDays: 2,
  pharmacyPreparationBufferDays: 1,
  deliveryBufferDays: 1,
  safetyMarginDays: 2,
} as const;

/** Buffer bumps applied to controlled-substance / cold-chain medications
 *  when no explicit override is set. Conservative starting values that
 *  ops can tune via `medication_refill_policy` rows later. */
export const CONTROLLED_SUBSTANCE_BUMP_DAYS = 3;
export const COLD_CHAIN_BUMP_DAYS = 2;

export function resolveRefillBuffer(
  policy: MedicationRefillPolicy | null,
): ResolvedRefillBuffer {
  // 1. Whole-buffer override — short-circuit.
  if (policy && policy.reminderBufferDays != null) {
    return {
      bufferDays: policy.reminderBufferDays,
      breakdown: {
        globalMinimumBufferDays: DEFAULT_BUFFER.globalMinimumBufferDays,
        doctorApprovalBufferDays: DEFAULT_BUFFER.doctorApprovalBufferDays,
        pharmacyPreparationBufferDays:
          DEFAULT_BUFFER.pharmacyPreparationBufferDays,
        deliveryBufferDays: DEFAULT_BUFFER.deliveryBufferDays,
        safetyMarginDays: DEFAULT_BUFFER.safetyMarginDays,
        controlledSubstanceBumpDays: 0,
        coldChainBumpDays: 0,
      },
      policyId: policy.id,
      matchedBy: policy.drugCode != null ? "drug_code" : "generic_group_code",
    };
  }

  // 2. Sub-day-count overrides (or defaults).
  const doctor = policy?.doctorApprovalBufferDays ??
    DEFAULT_BUFFER.doctorApprovalBufferDays;
  const pharmacy = policy?.pharmacyPreparationBufferDays ??
    DEFAULT_BUFFER.pharmacyPreparationBufferDays;
  const delivery = policy?.deliveryBufferDays ??
    DEFAULT_BUFFER.deliveryBufferDays;
  const safety = policy?.safetyMarginDays ?? DEFAULT_BUFFER.safetyMarginDays;
  const global = DEFAULT_BUFFER.globalMinimumBufferDays;

  // 3. Bumps applied only when there is no explicit sub-day override
  // either — the operator hasn't already taken the longer-than-default
  // route, so the flag still wants to nudge us upward.
  const hasSubdayOverride = policy != null && (
    policy.doctorApprovalBufferDays != null ||
    policy.pharmacyPreparationBufferDays != null ||
    policy.deliveryBufferDays != null ||
    policy.safetyMarginDays != null
  );

  const controlledBump = (policy?.isControlledSubstance && !hasSubdayOverride)
    ? CONTROLLED_SUBSTANCE_BUMP_DAYS
    : 0;
  const coldChainBump = (policy?.isColdChain && !hasSubdayOverride)
    ? COLD_CHAIN_BUMP_DAYS
    : 0;

  const summed = doctor + pharmacy + delivery + safety + controlledBump +
    coldChainBump;
  const bufferDays = Math.max(global, summed);

  return {
    bufferDays,
    breakdown: {
      globalMinimumBufferDays: global,
      doctorApprovalBufferDays: doctor,
      pharmacyPreparationBufferDays: pharmacy,
      deliveryBufferDays: delivery,
      safetyMarginDays: safety,
      controlledSubstanceBumpDays: controlledBump,
      coldChainBumpDays: coldChainBump,
    },
    policyId: policy?.id ?? null,
    matchedBy: policy == null
      ? "default"
      : policy.drugCode != null
      ? "drug_code"
      : "generic_group_code",
  };
}
