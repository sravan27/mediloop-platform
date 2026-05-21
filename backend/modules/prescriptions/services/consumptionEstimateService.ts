/**
 * ConsumptionEstimateService — Phase 2 PR 9.
 *
 * Pure depletion math + persistence wiring.
 *
 * Inputs (per PR 9 scope): prescribed quantity, dosage, frequency,
 * and pack size. The prescription's `unit` is taken at face value
 * (FR/LU convention: doctors prescribe in dose units like "30
 * tablets", not "3 boxes"). `box_size` is informational only for
 * the math; if it's missing, the formula still works — that's
 * exactly the "missing pack size" test case the PR scope calls for.
 *
 * Math
 * ----
 *   units_per_day      = dose_amount * frequency_per_day
 *                        (dose_amount defaults to 1 — Choice 2.A)
 *   units_on_hand      = prescribed_quantity  (assume freshly dispensed
 *                        at `dispensedAt`)
 *   days_remaining     = floor(units_on_hand / units_per_day)
 *   run_out_date       = dispensedAt + days_remaining days
 *   next_eligible      = run_out_date - REMINDER_LEAD_DAYS
 *
 * Strict input policy (Choice 2.A)
 * --------------------------------
 *   prescribed_quantity AND frequency_per_day MUST be present and
 *   positive. If either is missing/zero the service throws
 *   `missing_consumption_inputs`. dose_amount + box_size default to
 *   1 when missing (the latter is unused in the formula but still
 *   surfaced through the row's metadata for transparency).
 *
 * Side effects
 * ------------
 *   - INSERT one `medication_consumption_estimates` row
 *     (history-tracked; latest-by-computed_at wins).
 *   - UPDATE `recurring_prescription_plans.next_eligible_refill_date`
 *     so the reminder sweep can find this plan.
 *   - Emit `refill.estimate_calculated` outbox event.
 *
 * Not in scope here: looking up the most-recent dispense date from
 * `pharmacy_orders`. A future PR will wire dispense events into a
 * recomputation; for PR 9 the entry point accepts an explicit
 * `dispensedAt` argument so the recurring-plan creation flow can
 * compute the initial estimate from the prescription's signing date.
 */

import type { QueryRunner } from "../../../shared/services/transaction.ts";
import {
  type QueryRunner as _Tx,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import {
  ConsumptionEstimateRepository,
  consumptionEstimateRepository,
  RecurringPlanRepository,
  recurringPlanRepository,
} from "../repositories/index.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { PrescriptionServiceError } from "./errors.ts";
import { extractConsumptionInputs } from "../dosage/structuredDosage.ts";
import type {
  ComputedConsumption,
  ConsumptionEstimateSource,
  MedicationConsumptionEstimate,
  PrescriptionItem,
  RecurringPrescriptionPlan,
} from "../types/index.ts";
import {
  MedicationRefillPolicyRepository,
  medicationRefillPolicyRepository,
} from "../../adherence/repositories/medicationRefillPolicyRepository.ts";
import {
  DEFAULT_BUFFER,
  resolveRefillBuffer,
} from "../../adherence/services/refillBufferResolver.ts";

type WithTransactionFn = typeof withTransaction;

/**
 * @deprecated Phase B replaces the hard-coded 5-day lead with the
 * dynamic buffer resolved by `refillBufferResolver`. Kept exported
 * so tests that captured the old constant continue to compile; the
 * value is now the global minimum (still 5) per spec §2.3.
 */
export const REMINDER_LEAD_DAYS = DEFAULT_BUFFER.globalMinimumBufferDays;

/** Default for `dose_amount` when missing on the prescription item. */
const DEFAULT_DOSE_AMOUNT = 1;

/** Pure-function depletion math. Exported separately so tests can
 *  hammer edge cases without needing a DB.
 *
 *  Phase B (PR 12) added an optional `reminderBufferDays` parameter
 *  so callers can pass a dynamically-resolved buffer. The default
 *  still matches the historical 5-day lead so existing callers and
 *  tests are unchanged. */
export function computeConsumption(
  inputs: {
    prescribedQuantity: number;
    doseAmount: number | null;
    frequencyPerDay: number | null;
  },
  dispensedAt: string,
  reminderBufferDays: number = REMINDER_LEAD_DAYS,
): ComputedConsumption {
  if (!Number.isFinite(inputs.prescribedQuantity) || inputs.prescribedQuantity <= 0) {
    throw PrescriptionServiceError.badRequest(
      "missing_consumption_inputs",
      "Prescription item is missing `prescribed_quantity` (or it is non-positive); cannot compute depletion.",
    );
  }
  if (!Number.isFinite(inputs.frequencyPerDay ?? NaN) || (inputs.frequencyPerDay ?? 0) <= 0) {
    throw PrescriptionServiceError.badRequest(
      "missing_consumption_inputs",
      "Prescription item is missing `frequency_per_day` (or it is non-positive); cannot compute depletion.",
    );
  }

  const doseAmount = (inputs.doseAmount == null || inputs.doseAmount <= 0)
    ? DEFAULT_DOSE_AMOUNT
    : inputs.doseAmount;
  const unitsPerDay = doseAmount * (inputs.frequencyPerDay ?? 0);

  const unitsOnHand = inputs.prescribedQuantity;
  const daysRemaining = Math.max(0, Math.floor(unitsOnHand / unitsPerDay));

  const runOutDate = addDaysIso(dispensedAt, daysRemaining);
  const safeBufferDays = Number.isFinite(reminderBufferDays) && reminderBufferDays >= 0
    ? Math.floor(reminderBufferDays)
    : REMINDER_LEAD_DAYS;
  const nextEligibleRefillDate = addDaysIso(runOutDate, -safeBufferDays);

  return {
    unitsOnHand,
    unitsPerDay,
    daysRemaining,
    runOutDate,
    nextEligibleRefillDate,
  };
}

export class ConsumptionEstimateService {
  constructor(
    private readonly estimateRepo: ConsumptionEstimateRepository =
      consumptionEstimateRepository,
    private readonly planRepo: RecurringPlanRepository = recurringPlanRepository,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly txRunner: WithTransactionFn = withTransaction,
    /** Phase B (PR 12) — when set, the service resolves the dynamic
     *  refill buffer from `medication_refill_policy` before invoking
     *  `computeConsumption`. Defaults to the live repository; tests
     *  pass a fake or `null` to keep using the static fallback. */
    private readonly policyRepo: MedicationRefillPolicyRepository | null =
      medicationRefillPolicyRepository,
  ) {}

  /**
   * Compute an estimate for the given plan + item, persist it, and
   * refresh the plan's `next_eligible_refill_date`. Returns the
   * new estimate row.
   *
   * Callers:
   *   - RecurringPlanService.createPlan (first estimate, dispensedAt
   *     = prescription.signedAt or plan.startDate).
   *   - Future dispense-event handler (re-estimate after each
   *     pharmacy_order completes).
   */
  async computeAndPersist(input: {
    plan: RecurringPrescriptionPlan;
    item: Pick<
      PrescriptionItem,
      | "id"
      | "prescribedQuantity"
      | "doseAmount"
      | "frequencyPerDay"
      | "structuredDosage"
      | "boxSize"
      | "medicationCode"
      | "genericGroupCode"
    >;
    dispensedAt: string;
    estimateSource: ConsumptionEstimateSource;
  }): Promise<MedicationConsumptionEstimate> {
    // Phase B: resolve the dynamic refill buffer for this medication
    // BEFORE the depletion math runs. Falls back to the global default
    // when no policy repository was injected (tests) or no row matches.
    let bufferDays: number = REMINDER_LEAD_DAYS;
    if (this.policyRepo) {
      const policy = await this.policyRepo.findApplicable({
        drugCode: input.item.medicationCode,
        genericGroupCode: input.item.genericGroupCode,
      });
      bufferDays = resolveRefillBuffer(policy).bufferDays;
    }

    const consumption = extractConsumptionInputs(input.item);
    if (!consumption.canEstimate) {
      throw PrescriptionServiceError.badRequest(
        "missing_consumption_inputs",
        consumption.requiresManualReview
          ? "Dosage schedule requires manual review; cannot auto-compute refill estimate."
          : "Prescription item is missing computable frequency; cannot compute depletion.",
      );
    }

    const computed = computeConsumption(
      {
        prescribedQuantity: input.item.prescribedQuantity,
        doseAmount: consumption.doseAmount,
        frequencyPerDay: consumption.frequencyPerDay,
      },
      input.dispensedAt,
      bufferDays,
    );

    return await this.txRunner(async (runner) => {
      const estimate = await this.estimateRepo.create(
        {
          recurringPlanId: input.plan.id,
          prescriptionItemId: input.plan.prescriptionItemId,
          patientId: input.plan.patientId,
          estimatedQuantityRemaining: computed.unitsOnHand,
          estimatedDaysRemaining: computed.daysRemaining,
          estimatedRunOutDate: computed.runOutDate,
          estimateSource: input.estimateSource,
        },
        runner,
      );

      await this.planRepo.setNextEligibleRefillDate(
        input.plan.id,
        computed.nextEligibleRefillDate,
        runner,
      );

      await this.outbox.appendEvent(
        {
          eventType: "refill.estimate_calculated",
          aggregateType: "recurring_plan",
          aggregateId: input.plan.id,
          tenantId: null,
          payload: {
            recurringPlanId: input.plan.id,
            prescriptionItemId: input.plan.prescriptionItemId,
            patientId: input.plan.patientId,
            estimatedDaysRemaining: computed.daysRemaining,
            estimatedRunOutDate: computed.runOutDate,
            nextEligibleRefillDate: computed.nextEligibleRefillDate,
            estimateSource: input.estimateSource,
            // Pack size is included only as a transparency hint;
            // the formula itself does not consume it.
            boxSize: input.item.boxSize,
          },
        },
        runner,
      );

      return estimate;
    });
  }
}

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------

/** Adds `days` (may be negative) to a YYYY-MM-DD or ISO-8601 input,
 *  returning a YYYY-MM-DD string (date only, no time). */
function addDaysIso(input: string, days: number): string {
  // Anchor on midnight UTC so DST never shifts the date arithmetic.
  const datePart = input.length >= 10 ? input.slice(0, 10) : input;
  const [y, m, d] = datePart.split("-").map((s) => Number.parseInt(s, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    throw new Error(`addDaysIso: invalid input ${input}`);
  }
  const ms = Date.UTC(y, m - 1, d) + days * 86_400_000;
  const out = new Date(ms);
  const yyyy = out.getUTCFullYear();
  const mm = String(out.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(out.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}
