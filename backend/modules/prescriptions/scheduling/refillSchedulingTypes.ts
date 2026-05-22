/**
 * Refill / reminder scheduling hints — read-only foundation (no notifications).
 */

import type { RecurringPlanCycleType } from "../types/recurring.ts";
import type { StructuredDosage } from "../dosage/structuredDosage.ts";

export type SchedulingConfidence = "high" | "medium" | "low" | "manual_review";

export type SchedulingReasonCode =
  | "daily_count_schedule"
  | "interval_schedule"
  | "weekly_pattern_average"
  | "specific_times_schedule"
  | "cyclic_average_schedule"
  | "cyclic_no_inner_schedule"
  | "prn_not_schedulable"
  | "complex_schedule_flagged"
  | "missing_frequency"
  | "missing_quantity"
  | "missing_anchor_date"
  | "missing_package_size"
  | "dose_confirmations_present"
  | "cycle_interval_applied";

export interface DailyConsumptionEstimate {
  doseAmount: number;
  unitsPerDay: number | null;
  frequencyPerDay: number | null;
  confidence: SchedulingConfidence;
  reasonCodes: SchedulingReasonCode[];
  manualReviewRequired: boolean;
}

export interface ReminderWindow {
  reminderBufferDays: number;
  estimatedRunOutDate: string | null;
  nextRefillDueDate: string | null;
  daysSupply: number | null;
}

export interface RefillSchedulingHint {
  nextRefillDueDate: string | null;
  estimatedRunOutDate: string | null;
  confidence: SchedulingConfidence;
  reasonCodes: SchedulingReasonCode[];
  manualReviewRequired: boolean;
  unitsPerDay: number | null;
  daysSupply: number | null;
  reminderBufferDays: number;
  /** Cycle-based eligibility (informational; does not replace consumption reminder). */
  nextCycleEligibleDate: string | null;
}

export interface RefillSchedulingInput {
  prescribedQuantity: number;
  structuredDosage?: StructuredDosage | null;
  doseAmount?: number | null;
  frequencyPerDay?: number | null;
  boxSize?: number | null;
  stockQuantity?: number | null;
  anchorDate: string;
  cycleType?: RecurringPlanCycleType;
  cycleDays?: number | null;
  previousRefillDate?: string | null;
  reminderBufferDays?: number;
  doseConfirmationCount?: number;
}
