/**
 * AdherenceEngine — Phase B (PR 12) orchestrator.
 *
 * Owns the side-effecting flow: load plan + item + history, run the
 * pure scorers, classify the risk, persist one immutable snapshot,
 * and append the matching outbox events. Everything happens inside
 * a single transaction so a partial failure cannot leave a snapshot
 * row without its outbox notification (or vice versa).
 *
 * Trigger entry points
 * --------------------
 *
 *   1. `buildSnapshotForDelivery({ outboxRecord })` — called by
 *      `AdherenceTriggerHandler` when `delivery.completed` arrives.
 *      The outbox row id is the snapshot's idempotency key — replays
 *      of the same event short-circuit on the partial unique index.
 *
 *   2. `buildSnapshotForSweep({ planId, triggeredAt })` — called by
 *      `AdherenceSweepService` for plans more than the configured
 *      grace period past their expected refill date. Emits
 *      `adherence.cycle_late` in addition to `adherence.snapshot_created`.
 *
 * Severe-risk path (spec §11.2 — Choice 3.A)
 * ------------------------------------------
 *
 *   The engine flips `severeRiskTriggered = true` and emits
 *   `adherence.severe_risk_detected` to the outbox when EITHER:
 *
 *     - the running counter of consecutive cycles with
 *       `adherence_score < 60` reaches 2, OR
 *     - the current trigger is a sweep AND
 *       `daysOverdue >= SEVERE_RISK_DELAY_DAYS` (14, per spec).
 *
 *   No notification handler subscribes to that event in Phase B —
 *   the data path is intentionally audit-only while we tune false
 *   positives.
 *
 * Unscored snapshots
 * ------------------
 *
 *   PRN plans, plans missing consumption inputs, and brand-new
 *   plans with no completed cycle yet all produce a snapshot with
 *   `adherenceRiskLevel = 'unscored'`. The reason is dumped into
 *   `componentsJson.unscoredReason` for the doctor UI.
 */

import {
  AdherenceSnapshotRepository,
  adherenceSnapshotRepository,
} from "../repositories/adherenceSnapshotRepository.ts";
import {
  MedicationRefillPolicyRepository,
  medicationRefillPolicyRepository,
} from "../repositories/medicationRefillPolicyRepository.ts";
import {
  type RecurringPlanRepository as PrescriptionsPlanRepo,
  recurringPlanRepository,
  type RefillRequestRepository as PrescriptionsRefillRepo,
  refillRequestRepository,
} from "../../prescriptions/repositories/index.ts";
import { prescriptionRepository } from "../../prescriptions/repositories/prescriptionRepository.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { withTransaction } from "../../../shared/services/transaction.ts";

import { resolveRefillBuffer } from "./refillBufferResolver.ts";
import {
  computeDepletion,
  daysBetweenIso,
  todayIsoUtc,
} from "./depletionCalculator.ts";
import { scoreRefillTiming } from "./refillTimingScorer.ts";
import { scoreRefillCompletion } from "./refillCompletionScorer.ts";
import {
  buildComponentsJson,
  computeAdherenceScore,
} from "./adherenceScoreCalculator.ts";
import {
  classifyAdherenceRisk,
  isSevereByConsecutiveLowCycles,
  SEVERE_RISK_LOW_SCORE_THRESHOLD,
} from "./adherenceRiskClassifier.ts";

import type {
  AdherenceComponentsJson,
  AdherenceSnapshot,
  AdherenceTriggerEvent,
} from "../types/index.ts";
import type { OutboxRecord } from "../../shared/events/outbox.types.ts";

type WithTransactionFn = typeof withTransaction;

/** A plan is "severely late" when it is at least this many days past
 *  its expected refill date. Mirrors spec §11.2 ("refill delayed >
 *  14 days"). */
export const SEVERE_RISK_DELAY_DAYS = 14;

/** Tolerance window the sweep uses to flag a plan as "cycle late". */
export const CYCLE_LATE_GRACE_DAYS = 14;

export interface BuildSnapshotResult {
  snapshot: AdherenceSnapshot;
  createdNew: boolean;
  /** True when this run also emitted `adherence.severe_risk_detected`. */
  severeRiskEmitted: boolean;
  /** True when this run also emitted `adherence.cycle_late` (sweep only). */
  cycleLateEmitted: boolean;
}

export interface BuildForDeliveryInput {
  outboxRecord: OutboxRecord;
  /** Optional override (otherwise inferred from the outbox payload). */
  recurringPlanId?: string | null;
  /** Override the "now" anchor used for elapsed-time math. Defaults
   *  to `todayIsoUtc()`. Tests use this to keep snapshots
   *  deterministic; production callers leave it unset. */
  now?: string;
}

export interface BuildForSweepInput {
  planId: string;
  /** YYYY-MM-DD. Defaults to today (UTC). */
  triggeredAt?: string;
}

export class AdherenceEngine {
  constructor(
    private readonly snapshotRepo: AdherenceSnapshotRepository =
      adherenceSnapshotRepository,
    private readonly policyRepo: MedicationRefillPolicyRepository =
      medicationRefillPolicyRepository,
    private readonly planRepo: PrescriptionsPlanRepo = recurringPlanRepository,
    private readonly refillRepo: PrescriptionsRefillRepo =
      refillRequestRepository,
    private readonly prescriptionRepo = prescriptionRepository,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly txRunner: WithTransactionFn = withTransaction,
  ) {}

  // -------------------------------------------------------------------
  // Public entry points
  // -------------------------------------------------------------------

  async buildSnapshotForDelivery(
    input: BuildForDeliveryInput,
  ): Promise<BuildSnapshotResult | null> {
    const planId = input.recurringPlanId ??
      (input.outboxRecord.payload?.recurringPlanId as string | undefined) ??
      null;
    if (!planId) {
      // The delivery payload's `recurringPlanId` is set by the trigger
      // handler after it resolves the order → refill_request → plan
      // chain. A missing id here is a publisher bug — log and skip.
      console.warn(
        `[AdherenceEngine] outbox=${input.outboxRecord.id} delivery.completed had no recurringPlanId — skipping`,
      );
      return null;
    }

    return await this.buildAndPersist({
      planId,
      triggeredByEvent: "delivery.completed",
      triggeredByOutboxId: input.outboxRecord.id,
      tenantId: input.outboxRecord.tenantId ?? null,
      correlationId: input.outboxRecord.correlationId ?? null,
      triggeredAt: input.now ?? todayIsoUtc(),
      sweepDaysOverdue: 0,
    });
  }

  async buildSnapshotForSweep(
    input: BuildForSweepInput,
  ): Promise<BuildSnapshotResult | null> {
    const today = input.triggeredAt ?? todayIsoUtc();
    const plan = await this.planRepo.findById(input.planId);
    if (!plan) return null;
    const overdueDays = plan.nextEligibleRefillDate
      ? Math.max(0, daysBetweenIso(plan.nextEligibleRefillDate, today))
      : 0;

    return await this.buildAndPersist({
      planId: plan.id,
      triggeredByEvent: "sweep",
      triggeredByOutboxId: null,
      tenantId: null,
      correlationId: null,
      triggeredAt: today,
      sweepDaysOverdue: overdueDays,
    });
  }

  // -------------------------------------------------------------------
  // Internal: end-to-end snapshot build
  // -------------------------------------------------------------------

  private async buildAndPersist(args: {
    planId: string;
    triggeredByEvent: AdherenceTriggerEvent;
    triggeredByOutboxId: string | null;
    tenantId: string | null;
    correlationId: string | null;
    triggeredAt: string;
    sweepDaysOverdue: number;
  }): Promise<BuildSnapshotResult | null> {
    const plan = await this.planRepo.findById(args.planId);
    if (!plan) {
      console.warn(
        `[AdherenceEngine] plan=${args.planId} not found — skipping`,
      );
      return null;
    }
    const item = await this.prescriptionRepo.findItemById(
      plan.prescriptionItemId,
    );
    if (!item) {
      console.warn(
        `[AdherenceEngine] item=${plan.prescriptionItemId} not found — skipping`,
      );
      return null;
    }
    const prescription = await this.prescriptionRepo.findById(
      plan.prescriptionId,
    );

    // Resolve dynamic buffer (informational for snapshots — the
    // buffer wins live at next-eligible-date computation. Phase B
    // captures it in components_json for explainability).
    const policy = await this.policyRepo.findApplicable({
      drugCode: item.medicationCode,
      genericGroupCode: item.genericGroupCode,
    });
    const buffer = resolveRefillBuffer(policy);

    // Fulfilled refill history — the timeline the timing/completion
    // scorers consume.
    const refills = await this.refillRepo.listByPlan(plan.id);
    const fulfilled = refills
      .filter((r) => r.status === "fulfilled")
      .sort((a, b) =>
        (a.updatedAt ?? a.createdAt).localeCompare(b.updatedAt ?? b.createdAt)
      );

    // PRN check — `frequency_per_day == null` is the closest signal
    // we have on the prescription_item until we add a dedicated
    // boolean. Phase C will introduce `is_prn` proper.
    const isPrn = item.frequencyPerDay == null;

    const depletion = computeDepletion(
      {
        prescribedQuantity: item.prescribedQuantity,
        doseAmount: item.doseAmount,
        frequencyPerDay: item.frequencyPerDay,
        boxSize: item.boxSize,
        isPrn,
      },
      // Anchor at plan.startDate — what we expected the cycle to last.
      plan.startDate,
      // Buffer is informational here; we want the un-buffered "days
      // supply" so the timing scorer compares to actual gap honestly.
      0,
    );

    // -----------------------------------------------------------
    // Score the present components.
    // -----------------------------------------------------------

    let timingResult: ReturnType<typeof scoreRefillTiming> = null;
    let completionResult: ReturnType<typeof scoreRefillCompletion> = null;
    let unscoredReason: AdherenceComponentsJson["unscoredReason"];

    if (plan.status !== "active" && plan.status !== "paused") {
      unscoredReason = "plan_inactive";
    } else if (depletion.unscoredReason === "prn_medication") {
      unscoredReason = "prn_medication";
    } else if (depletion.unscoredReason === "missing_consumption_inputs") {
      unscoredReason = "missing_consumption_inputs";
    } else if (fulfilled.length === 0) {
      // We need at least one fulfilled refill to compute timing.
      // Completion can technically score "0 / expected" but for
      // explainability we mark the whole snapshot as unscored —
      // the engine emits it anyway so the timeline has a row.
      unscoredReason = "no_completed_cycle";
    } else if (depletion.estimatedDaysSupply != null) {
      // Timing: gap between the two most-recent fulfilments.
      // Fallback: gap between plan.startDate and the only fulfilment.
      const lastTime = isoTimestampOrNull(
        fulfilled[fulfilled.length - 1].updatedAt,
      ) ?? args.triggeredAt;
      const prevTime = fulfilled.length >= 2
        ? (isoTimestampOrNull(fulfilled[fulfilled.length - 2].updatedAt) ??
          plan.startDate)
        : plan.startDate;
      const gapDays = Math.max(
        1,
        daysBetweenIso(prevTime.slice(0, 10), lastTime.slice(0, 10)),
      );
      timingResult = scoreRefillTiming({
        expectedDaysSupply: depletion.estimatedDaysSupply,
        actualDaysBetweenRefills: gapDays,
      });

      // Completion: count fulfilled vs expected by now.
      const elapsedDays = Math.max(
        1,
        daysBetweenIso(plan.startDate, args.triggeredAt),
      );
      const expectedRefills = Math.max(
        1,
        Math.min(
          plan.totalAllowedRefills,
          Math.ceil(elapsedDays / depletion.estimatedDaysSupply),
        ),
      );
      completionResult = scoreRefillCompletion({
        completedRefills: fulfilled.length,
        expectedRefills,
      });
    }

    const aggregate = computeAdherenceScore({
      timing: timingResult?.normalisedScore ?? null,
      completion: completionResult?.normalisedScore ?? null,
    });

    const adherenceScore = aggregate.score;
    const riskLevel = unscoredReason
      ? "unscored"
      : classifyAdherenceRisk(adherenceScore);

    // Running counter of consecutive cycles with score < 60.
    const previousSnapshots = await this.snapshotRepo.listForPlan(plan.id, {
      limit: 5,
    });
    const previousLowStreak =
      previousSnapshots[0]?.consecutiveLowCycles ?? 0;
    const thisCycleIsLow = adherenceScore != null &&
      adherenceScore < SEVERE_RISK_LOW_SCORE_THRESHOLD;
    const consecutiveLowCycles = thisCycleIsLow ? previousLowStreak + 1 : 0;

    // Severe-risk gate (spec §11.2).
    const isSevere = thisCycleIsLow &&
        isSevereByConsecutiveLowCycles(consecutiveLowCycles) ||
      (args.triggeredByEvent === "sweep" &&
        args.sweepDaysOverdue >= SEVERE_RISK_DELAY_DAYS);

    const componentsJson = buildComponentsJson({
      timing: timingResult
        ? {
          expectedDaysSupply: timingResult.expectedDaysSupply,
          actualDaysBetweenRefills: timingResult.actualDaysBetweenRefills,
          ratio: timingResult.ratio,
          rawScore: timingResult.rawScore,
          normalisedScore: timingResult.normalisedScore,
          classification: timingResult.classification,
        }
        : null,
      completion: completionResult
        ? {
          completedRefills: completionResult.completedRefills,
          expectedRefills: completionResult.expectedRefills,
          rawScore: completionResult.rawScore,
          normalisedScore: completionResult.normalisedScore,
        }
        : null,
      doseConfirmation: null,
      unscoredReason,
      aggregate,
    });
    // Stash buffer breakdown for explainability — doctor UI can
    // render "buffer 6 days because pharmacy=1 + delivery=1 + ...".
    (componentsJson as unknown as Record<string, unknown>).bufferBreakdown =
      buffer;

    // -----------------------------------------------------------
    // Persist + emit, all in one transaction.
    // -----------------------------------------------------------

    return await this.txRunner(async (runner) => {
      const { snapshot, createdNew } = await this.snapshotRepo.create({
        recurringPlanId: plan.id,
        prescriptionId: plan.prescriptionId,
        prescriptionItemId: plan.prescriptionItemId,
        patientId: plan.patientId,
        animalId: prescription?.animalId ?? null,
        triggeredByEvent: args.triggeredByEvent,
        triggeredByOutboxId: args.triggeredByOutboxId,
        consecutiveLowCycles,
        refillTimingScore: timingResult?.normalisedScore ?? null,
        refillCompletionScore: completionResult?.normalisedScore ?? null,
        doseConfirmationScore: null,
        clinicalSignalScore: null,
        adherenceScore,
        adherenceRiskLevel: riskLevel,
        componentsJson,
        isPrn,
        severeRiskTriggered: Boolean(isSevere),
        windowStartDate: plan.startDate,
        windowEndDate: args.triggeredAt,
      }, runner);

      // ON CONFLICT replay — short-circuit, no event re-emission.
      if (!createdNew) {
        return {
          snapshot,
          createdNew: false,
          severeRiskEmitted: false,
          cycleLateEmitted: false,
        };
      }

      // Always emit snapshot_created so analytics + future patient
      // surfaces have a heartbeat per cycle.
      await this.outbox.appendEvent({
        eventType: "adherence.snapshot_created",
        aggregateType: "recurring_plan",
        aggregateId: plan.id,
        tenantId: args.tenantId,
        correlationId: args.correlationId,
        payload: {
          snapshotId: snapshot.id,
          recurringPlanId: plan.id,
          prescriptionId: plan.prescriptionId,
          prescriptionItemId: plan.prescriptionItemId,
          patientId: plan.patientId,
          animalId: prescription?.animalId ?? null,
          adherenceScore,
          adherenceRiskLevel: riskLevel,
          componentsPresent: aggregate.componentsPresent,
          triggeredByEvent: args.triggeredByEvent,
        },
      }, runner);

      let cycleLateEmitted = false;
      if (
        args.triggeredByEvent === "sweep" &&
        args.sweepDaysOverdue >= CYCLE_LATE_GRACE_DAYS
      ) {
        await this.outbox.appendEvent({
          eventType: "adherence.cycle_late",
          aggregateType: "recurring_plan",
          aggregateId: plan.id,
          tenantId: args.tenantId,
          correlationId: args.correlationId,
          payload: {
            snapshotId: snapshot.id,
            recurringPlanId: plan.id,
            prescriptionId: plan.prescriptionId,
            patientId: plan.patientId,
            animalId: prescription?.animalId ?? null,
            daysOverdue: args.sweepDaysOverdue,
            nextEligibleRefillDate: plan.nextEligibleRefillDate,
          },
        }, runner);
        cycleLateEmitted = true;
      }

      let severeRiskEmitted = false;
      if (isSevere) {
        await this.outbox.appendEvent({
          eventType: "adherence.severe_risk_detected",
          aggregateType: "recurring_plan",
          aggregateId: plan.id,
          tenantId: args.tenantId,
          correlationId: args.correlationId,
          payload: {
            snapshotId: snapshot.id,
            recurringPlanId: plan.id,
            prescriptionId: plan.prescriptionId,
            patientId: plan.patientId,
            animalId: prescription?.animalId ?? null,
            adherenceScore,
            adherenceRiskLevel: riskLevel,
            consecutiveLowCycles,
            sweepDaysOverdue: args.sweepDaysOverdue,
            // No medical details. The doctor UI does its own lookup.
          },
        }, runner);
        severeRiskEmitted = true;
      }

      return {
        snapshot,
        createdNew: true,
        severeRiskEmitted,
        cycleLateEmitted,
      };
    });
  }
}

function isoTimestampOrNull(v: string | null | undefined): string | null {
  if (!v) return null;
  return v;
}

export const adherenceEngine = new AdherenceEngine();

// Re-export buffer types/utility so callers can compose easily.
export { CYCLE_LATE_GRACE_DAYS as ADHERENCE_CYCLE_LATE_GRACE_DAYS };
