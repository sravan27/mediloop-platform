/**
 * Pure refill / reminder scheduling calculations.
 *
 * Foundation only — does NOT create notifications, approve refills, or
 * route to pharmacy. Aligns with `computeConsumption()` semantics used
 * by `ConsumptionEstimateService` for `next_eligible_refill_date`.
 */

import {
  deriveFrequencyPerDay,
  extractConsumptionInputs,
  mergeItemDosageFields,
  type StructuredDosage,
  type StructuredFrequency,
} from "../dosage/structuredDosage.ts";
import { DEFAULT_BUFFER } from "../../adherence/services/refillBufferResolver.ts";
import { addDaysIso } from "../../adherence/services/depletionCalculator.ts";
import type { RecurringPlanCycleType } from "../types/recurring.ts";
import type {
  DailyConsumptionEstimate,
  RefillSchedulingHint,
  RefillSchedulingInput,
  ReminderWindow,
  SchedulingConfidence,
  SchedulingReasonCode,
} from "./refillSchedulingTypes.ts";

export type {
  DailyConsumptionEstimate,
  RefillSchedulingHint,
  RefillSchedulingInput,
  ReminderWindow,
  SchedulingConfidence,
  SchedulingReasonCode,
} from "./refillSchedulingTypes.ts";

const DEFAULT_DOSE_AMOUNT = 1;
const DEFAULT_REMINDER_BUFFER_DAYS = DEFAULT_BUFFER.globalMinimumBufferDays;

function uniqReasons(codes: SchedulingReasonCode[]): SchedulingReasonCode[] {
  return [...new Set(codes)];
}

function worseConfidence(
  a: SchedulingConfidence,
  b: SchedulingConfidence,
): SchedulingConfidence {
  const order: SchedulingConfidence[] = [
    "high",
    "medium",
    "low",
    "manual_review",
  ];
  return order.indexOf(a) >= order.indexOf(b) ? a : b;
}

function classifyFrequencyType(
  frequency: StructuredFrequency | null | undefined,
): {
  frequencyPerDay: number | null;
  confidence: SchedulingConfidence;
  reasonCodes: SchedulingReasonCode[];
  manualReviewRequired: boolean;
} {
  if (!frequency) {
    return {
      frequencyPerDay: null,
      confidence: "manual_review",
      reasonCodes: ["missing_frequency"],
      manualReviewRequired: true,
    };
  }

  switch (frequency.type) {
    case "prn":
      return {
        frequencyPerDay: null,
        confidence: "manual_review",
        reasonCodes: ["prn_not_schedulable"],
        manualReviewRequired: true,
      };
    case "daily_count": {
      const freq = frequency.count > 0 ? frequency.count : null;
      return {
        frequencyPerDay: freq,
        confidence: freq ? "high" : "manual_review",
        reasonCodes: freq ? ["daily_count_schedule"] : ["missing_frequency"],
        manualReviewRequired: !freq,
      };
    }
    case "interval": {
      const freq = deriveFrequencyPerDay(frequency);
      return {
        frequencyPerDay: freq != null && freq > 0 ? freq : null,
        confidence: freq != null && freq > 0 ? "high" : "manual_review",
        reasonCodes: freq != null && freq > 0
          ? ["interval_schedule"]
          : ["missing_frequency"],
        manualReviewRequired: !(freq != null && freq > 0),
      };
    }
    case "weekly_pattern": {
      const freq = deriveFrequencyPerDay(frequency);
      return {
        frequencyPerDay: freq != null && freq > 0 ? freq : null,
        confidence: freq != null && freq > 0 ? "medium" : "manual_review",
        reasonCodes: freq != null && freq > 0
          ? ["weekly_pattern_average"]
          : ["missing_frequency"],
        manualReviewRequired: !(freq != null && freq > 0),
      };
    }
    case "specific_times": {
      const freq = deriveFrequencyPerDay(frequency);
      return {
        frequencyPerDay: freq != null && freq > 0 ? freq : null,
        confidence: freq != null && freq > 0 ? "medium" : "manual_review",
        reasonCodes: freq != null && freq > 0
          ? ["specific_times_schedule"]
          : ["missing_frequency"],
        manualReviewRequired: !(freq != null && freq > 0),
      };
    }
    case "cyclic": {
      if (!frequency.activeSchedule) {
        return {
          frequencyPerDay: null,
          confidence: "manual_review",
          reasonCodes: ["cyclic_no_inner_schedule"],
          manualReviewRequired: true,
        };
      }
      const freq = deriveFrequencyPerDay(frequency);
      return {
        frequencyPerDay: freq != null && freq > 0 ? freq : null,
        confidence: freq != null && freq > 0 ? "medium" : "manual_review",
        reasonCodes: freq != null && freq > 0
          ? ["cyclic_average_schedule"]
          : ["cyclic_no_inner_schedule"],
        manualReviewRequired: !(freq != null && freq > 0),
      };
    }
    default:
      return {
        frequencyPerDay: null,
        confidence: "manual_review",
        reasonCodes: ["missing_frequency"],
        manualReviewRequired: true,
      };
  }
}

/** Estimate average daily consumption from structured dosage + legacy fields. */
export function estimateDailyConsumptionFromStructuredDosage(input: {
  structuredDosage?: StructuredDosage | null;
  doseAmount?: number | null;
  frequencyPerDay?: number | null;
}): DailyConsumptionEstimate {
  const reasonCodes: SchedulingReasonCode[] = [];
  let confidence: SchedulingConfidence = "high";
  let manualReviewRequired = false;
  const flaggedForReview = input.structuredDosage?.requiresManualReview === true;
  if (flaggedForReview) {
    reasonCodes.push("complex_schedule_flagged");
  }

  const merged = mergeItemDosageFields({
    structuredDosage: input.structuredDosage,
    doseAmount: input.doseAmount,
    frequencyPerDay: input.frequencyPerDay,
  });

  const doseAmount = (merged.legacy.doseAmount == null ||
      merged.legacy.doseAmount <= 0)
    ? DEFAULT_DOSE_AMOUNT
    : merged.legacy.doseAmount;

  const freqType = input.structuredDosage?.frequency?.type;
  let unitsPerDay: number | null = null;
  let frequencyPerDay: number | null = merged.legacy.frequencyPerDay;

  if (freqType === "prn") {
    return {
      doseAmount,
      unitsPerDay: null,
      frequencyPerDay: null,
      confidence: "manual_review",
      reasonCodes: uniqReasons([...reasonCodes, "prn_not_schedulable"]),
      manualReviewRequired: true,
    };
  }

  if (input.structuredDosage?.frequency) {
    const classified = classifyFrequencyType(input.structuredDosage.frequency);
    frequencyPerDay = classified.frequencyPerDay;
    unitsPerDay = classified.frequencyPerDay != null
      ? doseAmount * classified.frequencyPerDay
      : null;
    reasonCodes.push(...classified.reasonCodes);
    confidence = worseConfidence(confidence, classified.confidence);
    manualReviewRequired = classified.manualReviewRequired;
    if (flaggedForReview && !classified.manualReviewRequired) {
      manualReviewRequired = false;
      confidence = worseConfidence("medium", classified.confidence);
    }
  } else {
    const consumption = extractConsumptionInputs(input);
    if (consumption.canEstimate && consumption.frequencyPerDay != null) {
      frequencyPerDay = consumption.frequencyPerDay;
      unitsPerDay = doseAmount * consumption.frequencyPerDay;
      reasonCodes.push("daily_count_schedule");
      if (flaggedForReview) {
        confidence = "medium";
        manualReviewRequired = false;
      }
    } else if (consumption.requiresManualReview || flaggedForReview) {
      confidence = "manual_review";
      manualReviewRequired = true;
    } else {
      reasonCodes.push("missing_frequency");
      confidence = "manual_review";
      manualReviewRequired = true;
    }
  }

  if (flaggedForReview && manualReviewRequired) {
    confidence = "manual_review";
  }

  return {
    doseAmount,
    unitsPerDay,
    frequencyPerDay,
    confidence,
    reasonCodes: uniqReasons(reasonCodes),
    manualReviewRequired,
  };
}

/** Days of supply from on-hand quantity and daily consumption. */
export function calculateMedicationRunOutDate(input: {
  anchorDate: string;
  unitsOnHand: number;
  unitsPerDay: number;
}): { estimatedRunOutDate: string; daysSupply: number } | null {
  if (!input.anchorDate?.trim() || input.anchorDate.length < 10) return null;
  if (!Number.isFinite(input.unitsOnHand) || input.unitsOnHand <= 0) return null;
  if (!Number.isFinite(input.unitsPerDay) || input.unitsPerDay <= 0) return null;

  const daysSupply = Math.max(0, Math.floor(input.unitsOnHand / input.unitsPerDay));
  return {
    estimatedRunOutDate: addDaysIso(input.anchorDate, daysSupply),
    daysSupply,
  };
}

/** Reminder window: run-out date minus lead buffer. */
export function determineReminderWindow(input: {
  estimatedRunOutDate: string;
  reminderBufferDays?: number;
}): ReminderWindow {
  const buffer = Number.isFinite(input.reminderBufferDays ?? NaN) &&
      (input.reminderBufferDays ?? 0) >= 0
    ? Math.floor(input.reminderBufferDays!)
    : DEFAULT_REMINDER_BUFFER_DAYS;

  return {
    reminderBufferDays: buffer,
    estimatedRunOutDate: input.estimatedRunOutDate,
    nextRefillDueDate: addDaysIso(input.estimatedRunOutDate, -buffer),
    daysSupply: null,
  };
}

/** Consumption-based next refill due (aligned with plan `next_eligible_refill_date`). */
export function calculateNextRefillDueDate(input: {
  anchorDate: string;
  unitsOnHand: number;
  unitsPerDay: number;
  reminderBufferDays?: number;
}): string | null {
  const runOut = calculateMedicationRunOutDate(input);
  if (!runOut) return null;
  const window = determineReminderWindow({
    estimatedRunOutDate: runOut.estimatedRunOutDate,
    reminderBufferDays: input.reminderBufferDays,
  });
  return window.nextRefillDueDate;
}

function resolveCycleDays(
  cycleType?: RecurringPlanCycleType,
  cycleDays?: number | null,
): number | null {
  if (cycleType === "monthly") return 30;
  if (cycleType === "days_supply" || cycleType === "custom") {
    return cycleDays != null && cycleDays > 0 ? Math.floor(cycleDays) : null;
  }
  return cycleDays != null && cycleDays > 0 ? Math.floor(cycleDays) : null;
}

function calculateNextCycleEligibleDate(input: {
  anchorDate: string;
  cycleType?: RecurringPlanCycleType;
  cycleDays?: number | null;
  previousRefillDate?: string | null;
}): string | null {
  const days = resolveCycleDays(input.cycleType, input.cycleDays);
  if (!days) return null;
  const base = input.previousRefillDate?.trim() ||
    input.anchorDate?.trim();
  if (!base || base.length < 10) return null;
  return addDaysIso(base.slice(0, 10), days);
}

/** Full scheduling hint for UI / read APIs (pure, no side effects). */
export function computeRefillSchedulingHint(
  input: RefillSchedulingInput,
): RefillSchedulingHint {
  const reasonCodes: SchedulingReasonCode[] = [];
  let confidence: SchedulingConfidence = "high";
  let manualReviewRequired = false;

  const bufferDays = Number.isFinite(input.reminderBufferDays ?? NaN) &&
      (input.reminderBufferDays ?? 0) >= 0
    ? Math.floor(input.reminderBufferDays!)
    : DEFAULT_REMINDER_BUFFER_DAYS;

  const anchor = input.anchorDate?.trim().slice(0, 10) ?? "";
  if (!anchor || anchor.length < 10) {
    return {
      nextRefillDueDate: null,
      estimatedRunOutDate: null,
      confidence: "manual_review",
      reasonCodes: ["missing_anchor_date"],
      manualReviewRequired: true,
      unitsPerDay: null,
      daysSupply: null,
      reminderBufferDays: bufferDays,
      nextCycleEligibleDate: null,
    };
  }

  const unitsOnHand = Number.isFinite(input.stockQuantity ?? NaN) &&
      (input.stockQuantity ?? 0) > 0
    ? input.stockQuantity!
    : input.prescribedQuantity;

  if (!Number.isFinite(unitsOnHand) || unitsOnHand <= 0) {
    return {
      nextRefillDueDate: null,
      estimatedRunOutDate: null,
      confidence: "manual_review",
      reasonCodes: ["missing_quantity"],
      manualReviewRequired: true,
      unitsPerDay: null,
      daysSupply: null,
      reminderBufferDays: bufferDays,
      nextCycleEligibleDate: calculateNextCycleEligibleDate({
        anchorDate: anchor,
        cycleType: input.cycleType,
        cycleDays: input.cycleDays,
        previousRefillDate: input.previousRefillDate,
      }),
    };
  }

  const daily = estimateDailyConsumptionFromStructuredDosage({
    structuredDosage: input.structuredDosage,
    doseAmount: input.doseAmount,
    frequencyPerDay: input.frequencyPerDay,
  });

  reasonCodes.push(...daily.reasonCodes);
  confidence = worseConfidence(confidence, daily.confidence);
  manualReviewRequired = manualReviewRequired || daily.manualReviewRequired;

  if (input.boxSize == null || input.boxSize <= 0) {
    reasonCodes.push("missing_package_size");
    if (confidence === "high") confidence = "low";
    else if (confidence === "medium") confidence = "low";
  }

  if ((input.doseConfirmationCount ?? 0) > 0) {
    reasonCodes.push("dose_confirmations_present");
  }

  const nextCycleEligibleDate = calculateNextCycleEligibleDate({
    anchorDate: anchor,
    cycleType: input.cycleType,
    cycleDays: input.cycleDays,
    previousRefillDate: input.previousRefillDate,
  });
  if (nextCycleEligibleDate) {
    reasonCodes.push("cycle_interval_applied");
  }

  if (
    manualReviewRequired ||
    daily.unitsPerDay == null ||
    daily.unitsPerDay <= 0
  ) {
    return {
      nextRefillDueDate: null,
      estimatedRunOutDate: null,
      confidence: manualReviewRequired ? "manual_review" : confidence,
      reasonCodes: uniqReasons(reasonCodes),
      manualReviewRequired,
      unitsPerDay: daily.unitsPerDay,
      daysSupply: null,
      reminderBufferDays: bufferDays,
      nextCycleEligibleDate,
    };
  }

  const runOut = calculateMedicationRunOutDate({
    anchorDate: anchor,
    unitsOnHand,
    unitsPerDay: daily.unitsPerDay,
  });

  if (!runOut) {
    return {
      nextRefillDueDate: null,
      estimatedRunOutDate: null,
      confidence: "manual_review",
      reasonCodes: uniqReasons([...reasonCodes, "missing_frequency"]),
      manualReviewRequired: true,
      unitsPerDay: daily.unitsPerDay,
      daysSupply: null,
      reminderBufferDays: bufferDays,
      nextCycleEligibleDate,
    };
  }

  const window = determineReminderWindow({
    estimatedRunOutDate: runOut.estimatedRunOutDate,
    reminderBufferDays: bufferDays,
  });

  return {
    nextRefillDueDate: window.nextRefillDueDate,
    estimatedRunOutDate: runOut.estimatedRunOutDate,
    confidence,
    reasonCodes: uniqReasons(reasonCodes),
    manualReviewRequired,
    unitsPerDay: daily.unitsPerDay,
    daysSupply: runOut.daysSupply,
    reminderBufferDays: bufferDays,
    nextCycleEligibleDate,
  };
}

export interface RefillSchedulingPreviewBody {
  startDate?: string;
  cycleType?: RecurringPlanCycleType;
  cycleDays?: number | null;
  previousRefillDate?: string | null;
  anchorDate?: string | null;
  reminderBufferDays?: number;
}

/** Build scheduling input from prescription item + optional active plan. */
export function buildRefillSchedulingInput(opts: {
  item: {
    prescribedQuantity: number;
    structuredDosage?: StructuredDosage | null;
    doseAmount?: number | null;
    frequencyPerDay?: number | null;
    boxSize?: number | null;
  };
  anchorDate: string;
  plan?: {
    cycleType: RecurringPlanCycleType;
    cycleDays: number | null;
    startDate: string;
  } | null;
  preview?: RefillSchedulingPreviewBody;
  doseConfirmationCount?: number;
}): RefillSchedulingInput {
  const preview = opts.preview;
  const anchor = (preview?.anchorDate ?? preview?.startDate ?? opts.anchorDate)
    .slice(0, 10);
  return {
    prescribedQuantity: opts.item.prescribedQuantity,
    structuredDosage: opts.item.structuredDosage,
    doseAmount: opts.item.doseAmount,
    frequencyPerDay: opts.item.frequencyPerDay,
    boxSize: opts.item.boxSize,
    anchorDate: anchor,
    cycleType: preview?.cycleType ?? opts.plan?.cycleType,
    cycleDays: preview?.cycleDays ?? opts.plan?.cycleDays,
    previousRefillDate: preview?.previousRefillDate ?? null,
    reminderBufferDays: preview?.reminderBufferDays,
    doseConfirmationCount: opts.doseConfirmationCount,
  };
}
