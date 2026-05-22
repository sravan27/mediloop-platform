/**
 * Builds read-only reminder visibility for recurring plan API responses.
 */

import { daysBetweenIso, todayIsoUtc } from "../../adherence/services/depletionCalculator.ts";
import {
  buildRefillSchedulingInput,
  computeRefillSchedulingHint,
} from "../scheduling/refillScheduling.ts";
import type { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import type {
  Prescription,
  PrescriptionItem,
  RecurringPlanReminderVisibility,
  RecurringPrescriptionPlan,
} from "../types/index.ts";

export function buildPlanReminderVisibility(input: {
  plan: RecurringPrescriptionPlan;
  item: Pick<
    PrescriptionItem,
    | "prescribedQuantity"
    | "structuredDosage"
    | "doseAmount"
    | "frequencyPerDay"
    | "boxSize"
  > | null;
  prescription: Pick<Prescription, "signedAt"> | null;
  cutoffDate?: string;
}): RecurringPlanReminderVisibility {
  const today = input.cutoffDate ?? todayIsoUtc();
  const lastSent = input.plan.lastReminderSentAt;

  if (!input.item) {
    const legacyDue = input.plan.nextEligibleRefillDate != null &&
      input.plan.nextEligibleRefillDate <= today;
    return {
      reminderDueSoon: legacyDue,
      manualReviewRequired: false,
      lastReminderSentAt: lastSent,
      nextRefillDueDate: input.plan.nextEligibleRefillDate,
      estimatedRunOutDate: null,
      schedulingConfidence: null,
    };
  }

  const anchor = input.prescription?.signedAt?.slice(0, 10) ??
    input.plan.startDate;
  const hint = computeRefillSchedulingHint(
    buildRefillSchedulingInput({
      item: input.item,
      anchorDate: anchor,
      plan: {
        cycleType: input.plan.cycleType,
        cycleDays: input.plan.cycleDays,
        startDate: input.plan.startDate,
      },
    }),
  );

  const schedulingDue = hint.nextRefillDueDate != null &&
    hint.nextRefillDueDate <= today;
  const legacyDue = input.plan.nextEligibleRefillDate != null &&
    input.plan.nextEligibleRefillDate <= today;

  return {
    reminderDueSoon: schedulingDue || legacyDue,
    manualReviewRequired: hint.manualReviewRequired,
    lastReminderSentAt: lastSent,
    nextRefillDueDate: hint.nextRefillDueDate ??
      input.plan.nextEligibleRefillDate,
    estimatedRunOutDate: hint.estimatedRunOutDate,
    schedulingConfidence: hint.confidence,
  };
}

/** Batch visibility for list endpoints (cached prescription/item lookups). */
export async function buildReminderVisibilityMap(
  plans: RecurringPrescriptionPlan[],
  prescriptionRepo: Pick<
    PrescriptionRepository,
    "findById" | "findItemById"
  >,
  cutoffDate?: string,
): Promise<Map<string, RecurringPlanReminderVisibility>> {
  const map = new Map<string, RecurringPlanReminderVisibility>();
  const rxCache = new Map<string, Prescription | null>();
  const itemCache = new Map<string, PrescriptionItem | null>();

  for (const plan of plans) {
    let rx = rxCache.get(plan.prescriptionId);
    if (rx === undefined) {
      rx = await prescriptionRepo.findById(plan.prescriptionId);
      rxCache.set(plan.prescriptionId, rx);
    }
    let item = itemCache.get(plan.prescriptionItemId);
    if (item === undefined) {
      item = await prescriptionRepo.findItemById(plan.prescriptionItemId);
      itemCache.set(plan.prescriptionItemId, item);
    }
    map.set(
      plan.id,
      buildPlanReminderVisibility({
        plan,
        item,
        prescription: rx,
        cutoffDate,
      }),
    );
  }
  return map;
}

export function isWithinReminderCooldown(
  plan: RecurringPrescriptionPlan,
  cooldownDays: number,
  today: string = todayIsoUtc(),
): boolean {
  if (!plan.lastReminderSentAt) return false;
  const sentDate = plan.lastReminderSentAt.slice(0, 10);
  return daysBetweenIso(sentDate, today) < cooldownDays;
}
