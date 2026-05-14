/**
 * RefillReminderService — Phase 2 PR 9.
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
 * Notifications
 * -------------
 *   No direct notification calls; the outbox events drive a future
 *   notification handler:
 *     - `refill.request_created` (system-triggered)
 *     - `refill.doctor_notified` (lets a notification handler know to
 *       page the prescribing doctor/vet)
 *   This is consistent with the existing pharmacy/payment/packaging
 *   flows that also emit outbox events for the notification layer
 *   instead of calling notification services synchronously.
 */

import {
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

      // Two outbox events: one for the canonical creation, one
      // dedicated to "notify the prescribing doctor / vet" so the
      // notification handler can filter on it without parsing
      // request_created payloads.
      await this.outbox.appendEvent(
        {
          eventType: "refill.request_created",
          aggregateType: "refill_request",
          aggregateId: created.id,
          tenantId: null,
          payload: {
            refillRequestId: created.id,
            recurringPlanId: plan.id,
            prescriptionItemId: plan.prescriptionItemId,
            patientId: plan.patientId,
            triggeredBy: created.triggeredBy,
            pharmacyTenantId: null,
          },
        },
        runner,
      );
      await this.outbox.appendEvent(
        {
          eventType: "refill.doctor_notified",
          aggregateType: "refill_request",
          aggregateId: created.id,
          tenantId: null,
          payload: {
            refillRequestId: created.id,
            recurringPlanId: plan.id,
            patientId: plan.patientId,
          },
        },
        runner,
      );

      return { outcome: "created", request: created };
    });
  }
}
