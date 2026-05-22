/**
 * RefillSchedulingReminderSweepService — scheduling-hint reminder foundation.
 *
 * When enabled via `MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED=true`:
 *   - Scans active recurring plans
 *   - Computes `computeRefillSchedulingHint` per item
 *   - Emits `refill.reminder_due` outbox events (notification fan-out)
 *
 * Does NOT:
 *   - create `refill_requests`
 *   - auto-approve or route to pharmacy
 *   - clear `next_eligible_refill_date` (legacy RefillReminderService still owns that path)
 */

import {
  includeManualReviewPlansInSweep,
  isRefillReminderSweepEnabled,
  refillReminderSweepBatchLimit,
  refillReminderSweepCooldownDays,
} from "../config/refillReminderSweepConfig.ts";
import {
  DEFAULT_REMINDER_LEAD_DAYS,
  type PatientRefillReminderPreferencesService,
  patientRefillReminderPreferencesService,
  shouldSkipReminderSweepForPatient,
} from "./patientRefillReminderPreferencesService.ts";
import { isRefillDueWithinLeadWindow } from "../utils/refillReminderDates.ts";
import {
  PrescriptionRepository,
  prescriptionRepository,
  RecurringPlanRepository,
  recurringPlanRepository,
  RefillRequestRepository,
  refillRequestRepository,
} from "../repositories/index.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import {
  buildRefillSchedulingInput,
  computeRefillSchedulingHint,
} from "../scheduling/refillScheduling.ts";
import {
  isWithinReminderCooldown,
} from "./recurringPlanReminderVisibility.ts";
import { todayIsoUtc } from "../../adherence/services/depletionCalculator.ts";
import type { RecurringPrescriptionPlan } from "../types/index.ts";

type WithTransactionFn = typeof withTransaction;

export type SweepSkipReason =
  | "not_due"
  | "manual_review"
  | "duplicate_window"
  | "cooldown"
  | "open_refill_request"
  | "exhausted"
  | "missing_item"
  | "no_scheduling_date"
  | "reminders_disabled"
  | "quiet_hours";

export interface SchedulingReminderSweepResult {
  enabled: boolean;
  scanned: number;
  emitted: number;
  skipped: Record<SweepSkipReason, number>;
  errors: Array<{ planId: string; message: string }>;
}

export interface PlanSweepOutcome {
  outcome: "emitted" | "skipped";
  skipReason?: SweepSkipReason;
}

export class RefillSchedulingReminderSweepService {
  constructor(
    private readonly planRepo: RecurringPlanRepository = recurringPlanRepository,
    private readonly requestRepo: RefillRequestRepository = refillRequestRepository,
    private readonly prescriptionRepo: PrescriptionRepository = prescriptionRepository,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly txRunner: WithTransactionFn = withTransaction,
    private readonly reminderPrefs: PatientRefillReminderPreferencesService =
      patientRefillReminderPreferencesService,
  ) {}

  async runSweep(options: {
    cutoffDate?: string;
    limit?: number;
    force?: boolean;
    /** When true, evaluate plans but do not write outbox rows or plan dedupe markers. */
    dryRun?: boolean;
    /** Injectable clock for tests (quiet hours). */
    at?: Date;
  } = {}): Promise<SchedulingReminderSweepResult> {
    if (!options.force && !isRefillReminderSweepEnabled()) {
      return {
        enabled: false,
        scanned: 0,
        emitted: 0,
        skipped: {} as Record<SweepSkipReason, number>,
        errors: [],
      };
    }

    const cutoffDate = options.cutoffDate ?? todayIsoUtc();
    const limit = options.limit ?? refillReminderSweepBatchLimit();
    const plans = await this.planRepo.listActiveForSchedulingSweep({ limit });

    const skipped: Record<string, number> = {};
    const bump = (r: SweepSkipReason) => {
      skipped[r] = (skipped[r] ?? 0) + 1;
    };

    const result: SchedulingReminderSweepResult = {
      enabled: true,
      scanned: plans.length,
      emitted: 0,
      skipped: skipped as Record<SweepSkipReason, number>,
      errors: [],
    };

    for (const plan of plans) {
      try {
        const outcome = await this.processPlan(
          plan,
          cutoffDate,
          options.at,
          options.dryRun === true,
        );
        if (outcome.outcome === "emitted") {
          result.emitted++;
        } else if (outcome.skipReason) {
          bump(outcome.skipReason);
        }
      } catch (err) {
        result.errors.push({
          planId: plan.id,
          message: err instanceof Error ? err.message : String(err),
        });
        console.warn(
          `[RefillSchedulingReminderSweep] plan=${plan.id} failed: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    return result;
  }

  async processPlan(
    plan: RecurringPrescriptionPlan,
    cutoffDate: string = todayIsoUtc(),
    at: Date = new Date(),
    dryRun = false,
  ): Promise<PlanSweepOutcome> {
    if (plan.status !== "active") {
      return { outcome: "skipped", skipReason: "exhausted" };
    }
    if (plan.refillsUsed >= plan.totalAllowedRefills) {
      return { outcome: "skipped", skipReason: "exhausted" };
    }

    const openRequest = await this.requestRepo.findOpenForPlan(plan.id);
    if (openRequest) {
      return { outcome: "skipped", skipReason: "open_refill_request" };
    }

    if (isWithinReminderCooldown(plan, refillReminderSweepCooldownDays(), cutoffDate)) {
      return { outcome: "skipped", skipReason: "cooldown" };
    }

    const item = await this.prescriptionRepo.findItemById(plan.prescriptionItemId);
    if (!item || item.prescriptionId !== plan.prescriptionId) {
      return { outcome: "skipped", skipReason: "missing_item" };
    }

    const prescription = await this.prescriptionRepo.findById(plan.prescriptionId);
    const anchor = prescription?.signedAt?.slice(0, 10) ?? plan.startDate;

    const hint = computeRefillSchedulingHint(
      buildRefillSchedulingInput({
        item,
        anchorDate: anchor,
        plan: {
          cycleType: plan.cycleType,
          cycleDays: plan.cycleDays,
          startDate: plan.startDate,
        },
      }),
    );

    const { preferences: patientPrefs, rows: prefRows } = await this.reminderPrefs
      .getWithRows(plan.patientId);
    const patientSkip = shouldSkipReminderSweepForPatient(prefRows, at);
    if (patientSkip.skip && patientSkip.reason) {
      return { outcome: "skipped", skipReason: patientSkip.reason };
    }

    if (hint.manualReviewRequired) {
      const allowManual = patientPrefs.allowManualReviewReminders ||
        includeManualReviewPlansInSweep();
      if (!allowManual) {
        return { outcome: "skipped", skipReason: "manual_review" };
      }
    }

    const dueDate = hint.nextRefillDueDate ??
      plan.nextEligibleRefillDate;
    if (!dueDate) {
      return { outcome: "skipped", skipReason: "no_scheduling_date" };
    }

    const leadDays = patientPrefs.reminderLeadDays ?? DEFAULT_REMINDER_LEAD_DAYS;
    if (!isRefillDueWithinLeadWindow(dueDate, cutoffDate, leadDays)) {
      return { outcome: "skipped", skipReason: "not_due" };
    }

    if (
      plan.lastReminderDueDate != null &&
      plan.lastReminderDueDate === dueDate.slice(0, 10)
    ) {
      return { outcome: "skipped", skipReason: "duplicate_window" };
    }

    if (dryRun) {
      return { outcome: "emitted" };
    }

    await this.txRunner(async (runner: QueryRunner) => {
      await this.outbox.appendEvent(
        {
          eventType: "refill.reminder_due",
          aggregateType: "recurring_plan",
          aggregateId: plan.id,
          tenantId: prescription?.professionalTenantId ?? null,
          payload: {
            reminderSweep: true,
            refillRequestId: null,
            recurringPlanId: plan.id,
            prescriptionId: plan.prescriptionId,
            prescriptionItemId: plan.prescriptionItemId,
            patientId: plan.patientId,
            animalId: prescription?.animalId ?? null,
            prescriberUserId: prescription?.prescriberUserId ?? null,
            prescriberType: prescription?.prescriberType ?? null,
            professionalTenantId: prescription?.professionalTenantId ?? null,
            cycleType: plan.cycleType,
            triggeredBy: "system",
            pharmacyTenantId: null,
            planRefillsRemaining: plan.totalAllowedRefills - plan.refillsUsed,
            nextRefillDueDate: dueDate,
            estimatedRunOutDate: hint.estimatedRunOutDate,
            schedulingConfidence: hint.confidence,
            manualReviewRequired: hint.manualReviewRequired,
          },
        },
        runner,
      );

      await this.planRepo.recordReminderSent(plan.id, dueDate, runner);
    });

    return { outcome: "emitted" };
  }
}

export const refillSchedulingReminderSweepService =
  new RefillSchedulingReminderSweepService();
