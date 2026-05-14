/**
 * Adherence engine — Phase B types (PR 12).
 *
 * Mirrors the schema introduced in migrations 084-086. Snake_case in
 * the DB, camelCase here.
 *
 * Design choices baked into these types (per `Mediloop adherence`
 * architecture doc + PR scope):
 *
 * - **Component scores are nullable.** Phase B only computes
 *   `refillTimingScore` and `refillCompletionScore`; the dose +
 *   clinical fields stay `null` until Phases C and D. The renormaliser
 *   uses `componentsPresent` (not "did the score == 0?") to decide
 *   what to fold into the weighted blend.
 * - **`adherenceRiskLevel` includes an explicit `'unscored'` value.**
 *   PRN medications, brand-new plans with no completed cycle yet, and
 *   plans missing consumption inputs all land here without polluting
 *   the green/orange/red bands the doctor UI shows.
 * - **`severeRiskTriggered` is a derived flag, not user input.** It
 *   is set by `AdherenceEngine` when §11.2 fires (score < 60 for ≥ 2
 *   consecutive cycles, or refill delayed > 14 days). The matching
 *   outbox event `adherence.severe_risk_detected` is intentionally
 *   not wired to any notification handler in Phase B (Choice 3.A).
 */

// ---------------------------------------------------------------------------
// Refill buffer policy (migration 084)
// ---------------------------------------------------------------------------

export interface MedicationRefillPolicy {
  id: string;
  /** Generic group code (e.g. ATC). NULL when this row only covers a
   *  specific brand. */
  genericGroupCode: string | null;
  /** Drug code (e.g. CIS-1234567). NULL when this row covers an
   *  entire generic group. */
  drugCode: string | null;
  /** Whole-buffer override (when set, the sub-day-counts are ignored
   *  by the resolver and this value wins). */
  reminderBufferDays: number | null;
  doctorApprovalBufferDays: number | null;
  pharmacyPreparationBufferDays: number | null;
  deliveryBufferDays: number | null;
  safetyMarginDays: number | null;
  isControlledSubstance: boolean;
  isColdChain: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Fully-resolved buffer the depletion engine uses. Every field is a
 *  number — the resolver collapses NULL overrides to defaults before
 *  returning. */
export interface ResolvedRefillBuffer {
  /** The effective `reminder_buffer_days` (max of the global minimum
   *  and the sum of the sub-day-counts). */
  bufferDays: number;
  /** Breakdown for explainability. */
  breakdown: {
    globalMinimumBufferDays: number;
    doctorApprovalBufferDays: number;
    pharmacyPreparationBufferDays: number;
    deliveryBufferDays: number;
    safetyMarginDays: number;
    /** Bumps applied when `is_controlled_substance` or `is_cold_chain`
     *  are TRUE but no explicit override is set. */
    controlledSubstanceBumpDays: number;
    coldChainBumpDays: number;
  };
  /** Which lookup row (if any) contributed the override. NULL means
   *  the resolver used pure defaults. */
  policyId: string | null;
  /** Match precedence the resolver used: drug_code > generic_group_code > default. */
  matchedBy: "drug_code" | "generic_group_code" | "default";
}

// ---------------------------------------------------------------------------
// Adherence snapshots (migration 085)
// ---------------------------------------------------------------------------

export type AdherenceTriggerEvent =
  | "delivery.completed"
  | "refill.fulfilled"
  | "sweep"
  | "manual";

export type AdherenceRiskLevel =
  | "green"
  | "orange"
  | "red"
  | "unscored";

/** Identifies which weighted components actually contributed to the
 *  aggregate `adherenceScore`. Phase B will always be
 *  `['timing', 'completion']` for scored snapshots and `[]` for
 *  `'unscored'`. */
export type AdherenceComponentKey =
  | "timing"
  | "completion"
  | "dose_confirmation"
  | "clinical_signal";

/** Shape of `components_json` — the explainability bag the doctor UI
 *  renders. Stored verbatim in JSONB. */
export interface AdherenceComponentsJson {
  /** Which components made it into the renormalised score. */
  componentsPresent: AdherenceComponentKey[];
  /** Per-component breakdown of raw inputs + normalised score. */
  components: {
    timing?: {
      expectedDaysSupply: number;
      actualDaysBetweenRefills: number;
      ratio: number; // expected / actual
      rawScore: number; // ratio * 100, clamped to [0, 200]
      normalisedScore: number; // [0, 100]
      classification:
        | "normal"
        | "possible_underuse"
        | "high_adherence_risk"
        | "possible_early_overuse"
        | "significant_anomaly";
    };
    completion?: {
      completedRefills: number;
      expectedRefills: number;
      rawScore: number; // (completed / expected) * 100, [0, 100]
      normalisedScore: number;
    };
    dose_confirmation?: {
      confirmedDoses: number;
      expectedDoses: number;
      rawScore: number;
      normalisedScore: number;
    };
    clinical_signal?: {
      // Schema reserved for Phase D; the snapshot row writer leaves
      // this absent until the wearable correlation layer ships.
      [k: string]: unknown;
    };
  };
  /** Renormalised weights (sum to 1.0). Helps the UI render
   *  "score based on refill behaviour only — no dose confirmation
   *  data available". */
  weightsApplied: Partial<Record<AdherenceComponentKey, number>>;
  /** Why `adherenceRiskLevel` is `'unscored'`, if so. */
  unscoredReason?:
    | "prn_medication"
    | "no_completed_cycle"
    | "missing_consumption_inputs"
    | "plan_inactive";
}

export interface AdherenceSnapshot {
  id: string;
  recurringPlanId: string;
  prescriptionId: string;
  prescriptionItemId: string;
  patientId: string;
  animalId: string | null;
  triggeredByEvent: AdherenceTriggerEvent;
  triggeredByOutboxId: string | null;
  consecutiveLowCycles: number;

  refillTimingScore: number | null;
  refillCompletionScore: number | null;
  doseConfirmationScore: number | null;
  clinicalSignalScore: number | null;

  adherenceScore: number | null;
  adherenceRiskLevel: AdherenceRiskLevel;

  componentsJson: AdherenceComponentsJson;

  isPrn: boolean;
  severeRiskTriggered: boolean;

  windowStartDate: string | null;
  windowEndDate: string | null;

  createdAt: string;
}

export interface CreateAdherenceSnapshot {
  recurringPlanId: string;
  prescriptionId: string;
  prescriptionItemId: string;
  patientId: string;
  animalId: string | null;
  triggeredByEvent: AdherenceTriggerEvent;
  triggeredByOutboxId: string | null;
  consecutiveLowCycles: number;
  refillTimingScore: number | null;
  refillCompletionScore: number | null;
  doseConfirmationScore: number | null;
  clinicalSignalScore: number | null;
  adherenceScore: number | null;
  adherenceRiskLevel: AdherenceRiskLevel;
  componentsJson: AdherenceComponentsJson;
  isPrn: boolean;
  severeRiskTriggered: boolean;
  windowStartDate: string | null;
  windowEndDate: string | null;
}

// ---------------------------------------------------------------------------
// Dose confirmations — Phase C scaffold (migration 086)
// ---------------------------------------------------------------------------

export type DoseConfirmationAction =
  | "taken"
  | "skipped"
  | "snoozed"
  | "side_effect"
  | "paused_by_doctor"
  | "ran_out"
  | "other"
  | "no_response";

export type DoseConfirmationSource =
  | "patient_app"
  | "smart_pillbox_ble"
  | "smart_pillbox_nfc"
  | "caregiver"
  | "dispensing_robot";

export interface DoseConfirmation {
  id: string;
  recurringPlanId: string;
  prescriptionItemId: string;
  patientId: string;
  animalId: string | null;
  scheduledAt: string | null;
  confirmedAt: string | null;
  action: DoseConfirmationAction;
  note: string | null;
  source: DoseConfirmationSource;
  createdAt: string;
}

export interface CreateDoseConfirmation {
  recurringPlanId: string;
  prescriptionItemId: string;
  patientId: string;
  animalId: string | null;
  scheduledAt: string | null;
  confirmedAt: string | null;
  action: DoseConfirmationAction;
  note: string | null;
  source: DoseConfirmationSource;
}

// ---------------------------------------------------------------------------
// Frontend PR 9 — wire body for POST /api/adherence/dose-confirmations.
//
// Scaffold-only contract:
//   - `prescriptionItemId`, `patientId`, `animalId` are NOT carried over
//     the wire; the service resolves them server-side from the plan
//     so a patient can't cross-reference another plan's item.
//   - `source` is forced to `"patient_app"` server-side.
//   - `no_response` is not accepted from the wire; that value is
//     reserved for a future Phase-C cron sweep.
//   - `scheduledAt` may be supplied if the FE knew about a prompted
//     time; otherwise the row is a free-form "I took this just now"
//     entry with NULL `scheduled_at`.
//   - `confirmedAt` defaults to `now()` server-side if omitted.
// ---------------------------------------------------------------------------

export type DoseConfirmationActionWire =
  | "taken"
  | "skipped"
  | "snoozed"
  | "side_effect"
  | "paused_by_doctor"
  | "ran_out"
  | "other";

export interface CreateDoseConfirmationBody {
  recurringPlanId: string;
  action: DoseConfirmationActionWire;
  /** Optional free-text patient note. Truncated server-side at 280 chars. */
  note?: string | null;
  /** Optional — if the FE knows the prompted dose time, it can echo it
   *  back so Phase C scoring can pair this row with the schedule. */
  scheduledAt?: string | null;
  /** Optional — defaults to "now" server-side. */
  confirmedAt?: string | null;
}
