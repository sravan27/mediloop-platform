import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  RecurringPlanCycleType,
  RecurringPlanStatus,
  RecurringPrescriptionPlan,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

/**
 * Data-access layer for `recurring_prescription_plans` (migration_072).
 *
 * Scope (Phase 2 PR 9):
 *   - create — INSERT a prescriber-created plan.
 *   - findById / findActiveByItemId — service reads.
 *   - listDueForReminder — driver of the reminder sweep:
 *       "active plans whose next_eligible_refill_date is on or before
 *        today + horizon days".
 *   - listByPatient / listByPrescription — patient + prescriber UIs.
 *   - markPaused / markResumed / markEnded / markCancelled — guarded
 *       lifecycle transitions.
 *   - bumpRefillsUsed — atomic +1 with auto-`ended` once the cap is
 *       reached. Used by the approval flow.
 *   - setNextEligibleRefillDate — recomputed by the consumption
 *       estimator after each dispense.
 *
 * The partial unique index on (prescription_item_id) WHERE status =
 * 'active' (declared in migration_072) is our concurrency guard; a
 * losing INSERT raises 23505 (unique_violation) which the service
 * surfaces as 409 `active_plan_exists`.
 *
 * No business rules / role checks / outbox / audit here.
 */

const COLUMNS = `
  id::text                                AS id,
  prescription_id::text                   AS prescription_id,
  prescription_item_id::text              AS prescription_item_id,
  patient_id::text                        AS patient_id,
  cycle_type,
  cycle_days,
  total_allowed_refills,
  refills_used,
  start_date,
  end_date,
  next_eligible_refill_date,
  status,
  requires_doctor_approval_each_time,
  secured_refill_mode,
  notes,
  last_reminder_sent_at,
  last_reminder_due_date,
  created_at,
  updated_at
`;

export interface CreateRecurringPlanRow {
  prescriptionId: string;
  prescriptionItemId: string;
  patientId: string;
  cycleType: RecurringPlanCycleType;
  cycleDays: number | null;
  totalAllowedRefills: number;
  startDate: string;
  endDate: string | null;
  requiresDoctorApprovalEachTime: boolean;
  securedRefillMode?: string;
  notes: string | null;
}

export class RecurringPlanRepository {
  async create(
    input: CreateRecurringPlanRow,
    runner: Querier = postgresService,
  ): Promise<RecurringPrescriptionPlan> {
    const { rows } = await runner.query(
      `INSERT INTO recurring_prescription_plans (
         prescription_id,
         prescription_item_id,
         patient_id,
         cycle_type,
         cycle_days,
         total_allowed_refills,
         start_date,
         end_date,
         requires_doctor_approval_each_time,
         secured_refill_mode,
         notes,
         status
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7::date, $8::date, $9, $10, $11, 'active'
       )
       RETURNING ${COLUMNS}`,
      [
        input.prescriptionId,
        input.prescriptionItemId,
        input.patientId,
        input.cycleType,
        input.cycleDays,
        input.totalAllowedRefills,
        input.startDate,
        input.endDate,
        input.requiresDoctorApprovalEachTime,
        input.securedRefillMode ?? "inherit",
        input.notes,
      ],
    );
    if (rows.length === 0) {
      throw new Error("recurring_prescription_plans.create: insert returned no row");
    }
    return rowToPlan(rows[0] as Record<string, unknown>);
  }

  async findById(
    id: string,
    runner: Querier = postgresService,
  ): Promise<RecurringPrescriptionPlan | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS} FROM recurring_prescription_plans WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (rows.length === 0) return null;
    return rowToPlan(rows[0] as Record<string, unknown>);
  }

  /**
   * Returns the active plan (if any) for a given prescription_item.
   * The partial unique index guarantees there's at most one.
   */
  async findActiveByItemId(
    prescriptionItemId: string,
    runner: Querier = postgresService,
  ): Promise<RecurringPrescriptionPlan | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM recurring_prescription_plans
        WHERE prescription_item_id = $1
          AND status = 'active'
        LIMIT 1`,
      [prescriptionItemId],
    );
    if (rows.length === 0) return null;
    return rowToPlan(rows[0] as Record<string, unknown>);
  }

  async listByPatient(
    patientId: string,
    options: { status?: RecurringPlanStatus; limit?: number } = {},
  ): Promise<RecurringPrescriptionPlan[]> {
    const params: unknown[] = [patientId];
    let sql = `SELECT ${COLUMNS}
                 FROM recurring_prescription_plans
                WHERE patient_id = $1`;
    if (options.status) {
      params.push(options.status);
      sql += ` AND status = $${params.length}`;
    }
    params.push(options.limit ?? 100);
    sql += ` ORDER BY created_at DESC LIMIT $${params.length}`;
    const { rows } = await postgresService.query(sql, params);
    return (rows as Record<string, unknown>[]).map(rowToPlan);
  }

  /**
   * Frontend PR 3 — list plans visible to a prescribing tenant.
   *
   * Joins `prescriptions` so we can filter by
   * `professional_tenant_id`. SELECT-only — no business rules.
   * Optional `status` filter mirrors `listByPatient`.
   */
  async listForPrescribingTenant(
    professionalTenantId: string,
    options: { status?: RecurringPlanStatus; limit?: number } = {},
  ): Promise<RecurringPrescriptionPlan[]> {
    const params: unknown[] = [professionalTenantId];
    let sql = `SELECT
        rpp.id::text                                AS id,
        rpp.prescription_id::text                   AS prescription_id,
        rpp.prescription_item_id::text              AS prescription_item_id,
        rpp.patient_id::text                        AS patient_id,
        rpp.cycle_type,
        rpp.cycle_days,
        rpp.total_allowed_refills,
        rpp.refills_used,
        rpp.start_date,
        rpp.end_date,
        rpp.next_eligible_refill_date,
        rpp.status,
        rpp.requires_doctor_approval_each_time,
        rpp.notes,
        rpp.created_at,
        rpp.updated_at
       FROM recurring_prescription_plans rpp
       JOIN prescriptions p ON p.id = rpp.prescription_id
      WHERE p.professional_tenant_id = $1`;
    if (options.status) {
      params.push(options.status);
      sql += ` AND rpp.status = $${params.length}`;
    }
    params.push(options.limit ?? 100);
    sql += ` ORDER BY rpp.created_at DESC LIMIT $${params.length}`;
    const { rows } = await postgresService.query(sql, params);
    return (rows as Record<string, unknown>[]).map(rowToPlan);
  }

  async listByPrescription(
    prescriptionId: string,
  ): Promise<RecurringPrescriptionPlan[]> {
    const { rows } = await postgresService.query(
      `SELECT ${COLUMNS}
         FROM recurring_prescription_plans
        WHERE prescription_id = $1
        ORDER BY created_at DESC`,
      [prescriptionId],
    );
    return (rows as Record<string, unknown>[]).map(rowToPlan);
  }

  /**
   * "Active plans whose next_eligible_refill_date is on or before
   * `cutoffDate`". The reminder sweep calls this with today's date
   * to find plans whose 5-day-before-depletion mark has arrived.
   *
   * Restricted to active plans that have NOT exhausted their refill
   * cap (refills_used < total_allowed_refills) so completed plans
   * stop firing reminders even if a stale next_eligible_refill_date
   * lingers.
   */
  async listDueForReminder(
    cutoffDate: string,
    options: { limit?: number } = {},
  ): Promise<RecurringPrescriptionPlan[]> {
    const limit = options.limit ?? 500;
    const { rows } = await postgresService.query(
      `SELECT ${COLUMNS}
         FROM recurring_prescription_plans
        WHERE status = 'active'
          AND next_eligible_refill_date IS NOT NULL
          AND next_eligible_refill_date <= $1::date
          AND refills_used < total_allowed_refills
        ORDER BY next_eligible_refill_date ASC
        LIMIT $2`,
      [cutoffDate, limit],
    );
    return (rows as Record<string, unknown>[]).map(rowToPlan);
  }

  /**
   * Guarded lifecycle transition `active | paused` -> `target`.
   * Returns null on miss so the service can surface a 409 with the
   * actual current status.
   */
  async transitionStatus(
    input: {
      planId: string;
      expectedIn: RecurringPlanStatus[];
      newStatus: RecurringPlanStatus;
    },
    runner: Querier = postgresService,
  ): Promise<RecurringPrescriptionPlan | null> {
    // Build $2,$3,... placeholders for the IN clause.
    const placeholders = input.expectedIn.map((_, i) => `$${i + 3}`).join(", ");
    const { rows } = await runner.query(
      `UPDATE recurring_prescription_plans
          SET status = $2
        WHERE id = $1
          AND status IN (${placeholders})
        RETURNING ${COLUMNS}`,
      [input.planId, input.newStatus, ...input.expectedIn],
    );
    if (rows.length === 0) return null;
    return rowToPlan(rows[0] as Record<string, unknown>);
  }

  /**
   * Atomic refills_used = refills_used + 1, also flipping `status`
   * to `ended` when the cap is reached so a future reminder sweep
   * skips the plan. Returns the updated row so the service can
   * inspect whether the plan ended in this same call.
   *
   * Guarded by `status = 'active'` AND
   * `refills_used < total_allowed_refills` to prevent over-bump on
   * a paused / ended plan.
   */
  async bumpRefillsUsed(
    planId: string,
    runner: Querier = postgresService,
  ): Promise<RecurringPrescriptionPlan | null> {
    const { rows } = await runner.query(
      `UPDATE recurring_prescription_plans
          SET refills_used = refills_used + 1,
              status = CASE
                         WHEN refills_used + 1 >= total_allowed_refills THEN 'ended'
                         ELSE 'active'
                       END,
              end_date = CASE
                           WHEN refills_used + 1 >= total_allowed_refills THEN CURRENT_DATE
                           ELSE end_date
                         END
        WHERE id = $1
          AND status = 'active'
          AND refills_used < total_allowed_refills
        RETURNING ${COLUMNS}`,
      [planId],
    );
    if (rows.length === 0) return null;
    return rowToPlan(rows[0] as Record<string, unknown>);
  }

  /**
   * Update the depletion estimate's "remind on" date. The
   * consumption estimator computes (run_out_date - 5 days) and
   * passes it here. NULL is allowed and is used by the reminder
   * sweep itself once a system-triggered refill is created (so the
   * same plan doesn't keep firing on subsequent sweeps until the
   * next dispense recomputes a fresh date).
   */
  async setNextEligibleRefillDate(
    planId: string,
    nextDate: string | null,
    runner: Querier = postgresService,
  ): Promise<RecurringPrescriptionPlan | null> {
    const { rows } = await runner.query(
      `UPDATE recurring_prescription_plans
          SET next_eligible_refill_date = $2::date
        WHERE id = $1
        RETURNING ${COLUMNS}`,
      [planId, nextDate],
    );
    if (rows.length === 0) return null;
    return rowToPlan(rows[0] as Record<string, unknown>);
  }

  /**
   * Active plans eligible for the scheduling-hint reminder sweep.
   * Does not filter by `next_eligible_refill_date` — due-ness is computed
   * in the sweep service from structured dosage hints.
   */
  async listActiveForSchedulingSweep(
    options: { limit?: number } = {},
  ): Promise<RecurringPrescriptionPlan[]> {
    const limit = options.limit ?? 500;
    const { rows } = await postgresService.query(
      `SELECT ${COLUMNS}
         FROM recurring_prescription_plans
        WHERE status = 'active'
          AND refills_used < total_allowed_refills
        ORDER BY COALESCE(next_eligible_refill_date, start_date) ASC NULLS LAST
        LIMIT $1`,
      [limit],
    );
    return (rows as Record<string, unknown>[]).map(rowToPlan);
  }

  /** Record dedupe metadata after a sweep reminder is emitted. */
  async recordReminderSent(
    planId: string,
    reminderDueDate: string,
    runner: Querier = postgresService,
  ): Promise<RecurringPrescriptionPlan | null> {
    const { rows } = await runner.query(
      `UPDATE recurring_prescription_plans
          SET last_reminder_sent_at = NOW(),
              last_reminder_due_date = $2::date
        WHERE id = $1
        RETURNING ${COLUMNS}`,
      [planId, reminderDueDate.slice(0, 10)],
    );
    if (rows.length === 0) return null;
    return rowToPlan(rows[0] as Record<string, unknown>);
  }
}

export const recurringPlanRepository = new RecurringPlanRepository();

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

function toIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function toIsoDate(v: unknown): string | null {
  // DATE columns come back as Date objects from node-postgres; we
  // want YYYY-MM-DD strings on the wire, not 'Z'-suffixed timestamps.
  if (v == null) return null;
  if (v instanceof Date) {
    const yyyy = v.getUTCFullYear();
    const mm = String(v.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(v.getUTCDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }
  const s = String(v);
  // If the driver returned a timestamp string, slice the date part.
  return s.length > 10 ? s.slice(0, 10) : s;
}

function toNumber(v: unknown): number {
  if (typeof v === "number") return v;
  return Number(v);
}

function rowToPlan(row: Record<string, unknown>): RecurringPrescriptionPlan {
  return {
    id: String(row.id),
    prescriptionId: String(row.prescription_id),
    prescriptionItemId: String(row.prescription_item_id),
    patientId: String(row.patient_id),
    cycleType: String(row.cycle_type) as RecurringPlanCycleType,
    cycleDays: row.cycle_days == null ? null : toNumber(row.cycle_days),
    totalAllowedRefills: toNumber(row.total_allowed_refills),
    refillsUsed: toNumber(row.refills_used),
    startDate: toIsoDate(row.start_date) ?? "",
    endDate: toIsoDate(row.end_date),
    nextEligibleRefillDate: toIsoDate(row.next_eligible_refill_date),
    status: String(row.status) as RecurringPlanStatus,
    requiresDoctorApprovalEachTime: Boolean(
      row.requires_doctor_approval_each_time,
    ),
    securedRefillMode: String(row.secured_refill_mode ?? "inherit") as RecurringPrescriptionPlan["securedRefillMode"],
    notes: row.notes == null ? null : String(row.notes),
    lastReminderSentAt: toIso(row.last_reminder_sent_at),
    lastReminderDueDate: toIsoDate(row.last_reminder_due_date),
    createdAt: toIso(row.created_at) ?? "",
    updatedAt: toIso(row.updated_at) ?? "",
  };
}
