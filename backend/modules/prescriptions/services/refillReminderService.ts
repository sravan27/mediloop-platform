/**
 * RefillReminderService — Phase 2 PR 9, updated in PR 10.
 *
 * Engine that turns "depletion is ~5 days away" into a `refill_request`
 * in `pending_doctor_approval` status. PR 9 design Choice B3: the
 * existing `refill_requests` table is the idempotency cursor — no
 * extra dedupe column or job-state table.
 *
 * Two entry points:
 *
 *   - `runSweep({ cutoffDate, limit })` — production usage. Reads all
 *     active plans whose `next_eligible_refill_date <= cutoffDate`
 *     (defaults to today) and tries to issue a system-triggered
 *     refill_request for each. Returns a summary so a future scheduler
 *     can log it.
 *
 *   - `processPlan(plan)` — single-plan path. Used by tests and by an
 *     event-driven retry loop. Encapsulates the per-plan logic so the
 *     sweep is a thin orchestration layer over it.
 *
 * Idempotency (Choice 3.B)
 * ------------------------
 *   Before creating a refill_request, the service checks
 *   `refillRequestRepository.findOpenForPlan(plan.id)`. If any
 *   non-terminal request already exists
 *   (`pending_doctor_approval` | `approved` | `sent_to_pharmacy`),
 *   the sweep no-ops for that plan. Once the in-flight request lands
 *   in a terminal state (`rejected` | `cancelled` | `fulfilled`),
 *   the next sweep is free to create the next cycle's request.
 *
 *   The service also clears `plan.next_eligible_refill_date` after a
 *   successful enqueue so subsequent sweeps don't re-evaluate the
 *   same plan until the next dispense recomputes a fresh date.
 *
 * Notifications (PR 10 Choice B)
 * ------------------------------
 *   The sweep emits exactly ONE outbox event per created refill
 *   request: `refill.reminder_due`. The notification handler reads
 *   this single event and fans out to BOTH the patient and the
 *   prescribing doctor/vet. This replaces the earlier
 *   "request_created + doctor_notified" pair so the doctor never
 *   receives two pushes for the same depletion cycle.
 *
 *   `refill.request_created` is reserved for the patient-initiated
 *   create path (`POST /api/refill-requests`), which has different
 *   audience semantics (patient confirmation + doctor action-needed).
 *
 *   The payload is intentionally rich enough for the notification
 *   handler to route + render without further DB lookups:
 *
 *     refillRequestId, recurringPlanId, prescriptionId,
 *     prescriptionItemId, patientId, prescriberUserId,
 *     prescriberType, professionalTenantId, animalId, cycleType,
 *     triggeredBy, planRefillsRemaining, pharmacyTenantId
 */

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
import type {
  RecurringPrescriptionPlan,
  RefillRequest,
} from "../types/index.ts";

type WithTransactionFn = typeof withTransaction;

export interface ReminderSweepResult {
  scanned: number;
  created: number;
  skippedDuplicate: number;
  skippedExhausted: number;
  errors: Array<{ planId: string; message: string }>;
}

export interface SingleReminderResult {
  outcome: "created" | "skipped_duplicate" | "skipped_exhausted";
  request?: RefillRequest;
  duplicateOfRequestId?: string;
}

function todayIso(): string {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export class RefillReminderService {
  constructor(
    private readonly planRepo: RecurringPlanRepository = recurringPlanRepository,
    private readonly requestRepo: RefillRequestRepository =
      refillRequestRepository,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly txRunner: WithTransactionFn = withTransaction,
    private readonly prescriptionRepo: PrescriptionRepository =
      prescriptionRepository,
  ) {}

  async runSweep(options: {
    cutoffDate?: string;
    limit?: number;
  } = {}): Promise<ReminderSweepResult> {
    const cutoffDate = options.cutoffDate ?? todayIso();
    const limit = options.limit ?? 500;

    const due = await this.planRepo.listDueForReminder(cutoffDate, { limit });
    const result: ReminderSweepResult = {
      scanned: due.length,
      created: 0,
      skippedDuplicate: 0,
      skippedExhausted: 0,
      errors: [],
    };

    for (const plan of due) {
      try {
        const outcome = await this.processPlan(plan);
        if (outcome.outcome === "created") result.created++;
        else if (outcome.outcome === "skipped_duplicate") {
          result.skippedDuplicate++;
        } else if (outcome.outcome === "skipped_exhausted") {
          result.skippedExhausted++;
        }
      } catch (err) {
        // One plan's failure must NEVER abort the whole sweep —
        // refill reminders are independent per patient. Log and
        // continue; ops can re-run on the next tick.
        result.errors.push({
          planId: plan.id,
          message: err instanceof Error ? err.message : String(err),
        });
        console.warn(
          `[RefillReminderService] plan=${plan.id} sweep failed: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    return result;
  }

  /**
   * Per-plan reminder logic. Idempotent: callable any number of
   * times without producing duplicate refill requests.
   */
  async processPlan(
    plan: RecurringPrescriptionPlan,
  ): Promise<SingleReminderResult> {
    if (plan.status !== "active") {
      return { outcome: "skipped_exhausted" };
    }
    if (plan.refillsUsed >= plan.totalAllowedRefills) {
      return { outcome: "skipped_exhausted" };
    }

    // Choice 3.B: existing open refill_request is the idempotency
    // cursor. We check OUTSIDE the tx for a clean read; the tx
    // re-checks before insert to defeat a TOCTOU race between two
    // concurrent sweeps.
    const existingOpen = await this.requestRepo.findOpenForPlan(plan.id);
    if (existingOpen) {
      return {
        outcome: "skipped_duplicate",
        duplicateOfRequestId: existingOpen.id,
      };
    }

    // Look up the prescription OUTSIDE the tx — it's read-only and
    // immutable post-sign. The result feeds the enriched outbox
    // payload (PR 10) so the notification handler can route to the
    // prescriber without an extra DB hop. We tolerate a missing row
    // (it would indicate data corruption) by emitting nulls; the
    // notification handler's guard will surface that as a permanent
    // failure for ops to investigate.
    const prescription = await this.prescriptionRepo.findById(
      plan.prescriptionId,
    );

    return await this.txRunner(async (runner) => {
      const stillOpen = await this.requestRepo.findOpenForPlan(plan.id, runner);
      if (stillOpen) {
        return {
          outcome: "skipped_duplicate",
          duplicateOfRequestId: stillOpen.id,
        };
      }

      const created = await this.requestRepo.create(
        {
          recurringPlanId: plan.id,
          prescriptionItemId: plan.prescriptionItemId,
          patientId: plan.patientId,
          triggeredBy: "system",
          // pharmacy is resolved at approval time (patient picks or
          // doctor overrides). System-triggered requests therefore
          // start with a NULL pharmacy_tenant_id.
          pharmacyTenantId: null,
        },
        runner,
      );

      // Clear next_eligible_refill_date so the same plan does not
      // re-evaluate on the next sweep until the next dispense
      // recomputes a fresh date.
      await this.planRepo.setNextEligibleRefillDate(plan.id, null, runner);

      // PR 10 Choice B: one event drives both audiences. The handler
      // fans out to patient + prescriber. We keep the payload small
      // but include every safe field the handler needs.
      await this.outbox.appendEvent(
        {
          eventType: "refill.reminder_due",
          aggregateType: "refill_request",
          aggregateId: created.id,
          tenantId: prescription?.professionalTenantId ?? null,
          payload: {
            refillRequestId: created.id,
            recurringPlanId: plan.id,
            prescriptionId: plan.prescriptionId,
            prescriptionItemId: plan.prescriptionItemId,
            patientId: plan.patientId,
            animalId: prescription?.animalId ?? null,
            prescriberUserId: prescription?.prescriberUserId ?? null,
            prescriberType: prescription?.prescriberType ?? null,
            professionalTenantId: prescription?.professionalTenantId ?? null,
            cycleType: plan.cycleType,
            triggeredBy: created.triggeredBy,
            pharmacyTenantId: null,
            planRefillsRemaining: plan.totalAllowedRefills - plan.refillsUsed,
          },
        },
        runner,
      );

      return { outcome: "created", request: created };
    });
  }
}
