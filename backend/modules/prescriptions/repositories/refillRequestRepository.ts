import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  RefillRequest,
  RefillRequestReviewStatus,
  RefillRequestStatus,
  RefillTriggeredBy,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

/**
 * Data-access layer for `refill_requests` (migration_073).
 *
 * Scope (Phase 2 PR 9):
 *   - create — INSERT a pending request (system- or patient-triggered).
 *   - findById / findOpenForPlan — service reads. `findOpenForPlan` is
 *     the idempotency cursor for the reminder sweep (Choice 3.B): a
 *     plan with an OPEN request (not rejected/cancelled/fulfilled)
 *     must not get a duplicate.
 *   - listByPatient / listByPlan — patient + prescriber UIs.
 *   - markApproved / markRejected — guarded `pending_doctor_approval`
 *     transitions, stamping `doctor_decision_*`.
 *   - markSentToPharmacy — guarded `approved` -> `sent_to_pharmacy`,
 *     stamps the resulting pharmacy + inbox routing.
 *   - markFulfilled — guarded `sent_to_pharmacy` -> `fulfilled` for
 *     the future PR that closes the loop on order completion.
 *   - markCancelled — guarded transition from any open state.
 *
 * All UPDATEs are guarded WHERE clauses on the expected source
 * status so racers cannot reopen or skip a transition.
 */

const COLUMNS = `
  id::text                                AS id,
  recurring_plan_id::text                 AS recurring_plan_id,
  prescription_item_id::text              AS prescription_item_id,
  patient_id::text                        AS patient_id,
  triggered_by,
  status,
  review_status,
  review_note,
  reviewed_by_user_id::text               AS reviewed_by_user_id,
  reviewed_by_membership_id::text         AS reviewed_by_membership_id,
  reviewed_at,
  follow_up_requested_at,
  manual_review_required_at,
  pharmacy_tenant_id::text                AS pharmacy_tenant_id,
  resulting_order_id::text                AS resulting_order_id,
  doctor_decision_user_id::text           AS doctor_decision_user_id,
  doctor_decision_at,
  doctor_rejection_reason,
  secured_artifact_id::text                AS secured_artifact_id,
  created_at,
  updated_at
`;

export interface CreateRefillRequestRow {
  recurringPlanId: string;
  prescriptionItemId: string;
  patientId: string;
  triggeredBy: RefillTriggeredBy;
  pharmacyTenantId: string | null;
}

const NON_TERMINAL_STATUSES: ReadonlyArray<RefillRequestStatus> = [
  "pending_doctor_approval",
  "approved",
  "sent_to_pharmacy",
] as const;

export class RefillRequestRepository {
  async create(
    input: CreateRefillRequestRow,
    runner: Querier = postgresService,
  ): Promise<RefillRequest> {
    const { rows } = await runner.query(
      `INSERT INTO refill_requests (
         recurring_plan_id,
         prescription_item_id,
         patient_id,
         triggered_by,
         pharmacy_tenant_id,
         status,
         review_status
       )
       VALUES ($1, $2, $3, $4, $5, 'pending_doctor_approval', 'pending_review')
       RETURNING ${COLUMNS}`,
      [
        input.recurringPlanId,
        input.prescriptionItemId,
        input.patientId,
        input.triggeredBy,
        input.pharmacyTenantId,
      ],
    );
    if (rows.length === 0) {
      throw new Error("refill_requests.create: insert returned no row");
    }
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  async findById(
    id: string,
    runner: Querier = postgresService,
  ): Promise<RefillRequest | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS} FROM refill_requests WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (rows.length === 0) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  /**
   * Choice 3.B idempotency cursor: "is there already a non-terminal
   * refill request for this plan?" Used by the reminder sweep AND by
   * patient-initiated refill creation to block duplicates without a
   * new migration.
   *
   * Non-terminal = `pending_doctor_approval` | `approved` |
   * `sent_to_pharmacy`. Once a request lands in
   * `rejected` | `cancelled` | `fulfilled`, the plan is free to
   * generate a new cycle.
   */
  async findOpenForPlan(
    recurringPlanId: string,
    runner: Querier = postgresService,
  ): Promise<RefillRequest | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM refill_requests
        WHERE recurring_plan_id = $1
          AND status IN ('pending_doctor_approval', 'approved', 'sent_to_pharmacy')
        ORDER BY created_at DESC
        LIMIT 1`,
      [recurringPlanId],
    );
    if (rows.length === 0) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  async listByPatient(
    patientId: string,
    options: { status?: RefillRequestStatus; limit?: number } = {},
  ): Promise<RefillRequest[]> {
    const params: unknown[] = [patientId];
    let sql = `SELECT ${COLUMNS}
                 FROM refill_requests
                WHERE patient_id = $1`;
    if (options.status) {
      params.push(options.status);
      sql += ` AND status = $${params.length}`;
    }
    params.push(options.limit ?? 100);
    sql += ` ORDER BY created_at DESC LIMIT $${params.length}`;
    const { rows } = await postgresService.query(sql, params);
    return (rows as Record<string, unknown>[]).map(rowToRequest);
  }

  /**
   * Frontend PR 3 — list refill requests for a prescribing tenant.
   *
   * Joins recurring_prescription_plans → prescriptions so we can
   * filter by `professional_tenant_id`. SELECT-only.
   */
  async listForPrescribingTenant(
    professionalTenantId: string,
    options: {
      status?: RefillRequestStatus;
      recurringPlanId?: string;
      limit?: number;
    } = {},
  ): Promise<RefillRequest[]> {
    const params: unknown[] = [professionalTenantId];
    let sql = `SELECT
        rr.id::text                              AS id,
        rr.recurring_plan_id::text               AS recurring_plan_id,
        rr.prescription_item_id::text            AS prescription_item_id,
        rr.patient_id::text                      AS patient_id,
        rr.triggered_by,
        rr.status,
        rr.review_status,
        rr.review_note,
        rr.reviewed_by_user_id::text              AS reviewed_by_user_id,
        rr.reviewed_by_membership_id::text         AS reviewed_by_membership_id,
        rr.reviewed_at,
        rr.follow_up_requested_at,
        rr.manual_review_required_at,
        rr.pharmacy_tenant_id::text              AS pharmacy_tenant_id,
        rr.resulting_order_id::text              AS resulting_order_id,
        rr.doctor_decision_user_id::text         AS doctor_decision_user_id,
        rr.doctor_decision_at,
        rr.doctor_rejection_reason,
        rr.secured_artifact_id::text              AS secured_artifact_id,
        rr.created_at,
        rr.updated_at
       FROM refill_requests rr
       JOIN recurring_prescription_plans rpp ON rpp.id = rr.recurring_plan_id
       JOIN prescriptions p ON p.id = rpp.prescription_id
      WHERE p.professional_tenant_id = $1`;
    if (options.status) {
      params.push(options.status);
      sql += ` AND rr.status = $${params.length}`;
    }
    if (options.recurringPlanId) {
      params.push(options.recurringPlanId);
      sql += ` AND rr.recurring_plan_id = $${params.length}`;
    }
    params.push(options.limit ?? 100);
    sql += ` ORDER BY rr.created_at DESC LIMIT $${params.length}`;
    const { rows } = await postgresService.query(sql, params);
    return (rows as Record<string, unknown>[]).map(rowToRequest);
  }

  async listByPlan(recurringPlanId: string): Promise<RefillRequest[]> {
    const { rows } = await postgresService.query(
      `SELECT ${COLUMNS}
         FROM refill_requests
        WHERE recurring_plan_id = $1
        ORDER BY created_at DESC`,
      [recurringPlanId],
    );
    return (rows as Record<string, unknown>[]).map(rowToRequest);
  }

  /**
   * Guarded transition `pending_doctor_approval` -> `approved`.
   * Stamps the doctor's identity + decision timestamp.
   */
  async markApproved(
    input: {
      requestId: string;
      doctorUserId: string;
      pharmacyTenantId: string;
      membershipId?: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<RefillRequest | null> {
    const { rows } = await runner.query(
      `UPDATE refill_requests
          SET status                  = 'approved',
              review_status           = 'approved',
              doctor_decision_user_id = $2,
              doctor_decision_at      = now(),
              reviewed_by_user_id     = $2,
              reviewed_by_membership_id = $4,
              reviewed_at             = now(),
              pharmacy_tenant_id      = $3
        WHERE id = $1
          AND status = 'pending_doctor_approval'
        RETURNING ${COLUMNS}`,
      [
        input.requestId,
        input.doctorUserId,
        input.pharmacyTenantId,
        input.membershipId ?? null,
      ],
    );
    if (rows.length === 0) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  /**
   * Guarded transition `pending_doctor_approval` -> `rejected`.
   */
  async markRejected(
    input: {
      requestId: string;
      doctorUserId: string;
      reason: string;
      membershipId?: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<RefillRequest | null> {
    const { rows } = await runner.query(
      `UPDATE refill_requests
          SET status                  = 'rejected',
              review_status           = 'rejected',
              doctor_decision_user_id = $2,
              doctor_decision_at      = now(),
              reviewed_by_user_id     = $2,
              reviewed_by_membership_id = $4,
              reviewed_at             = now(),
              doctor_rejection_reason = $3
        WHERE id = $1
          AND status = 'pending_doctor_approval'
        RETURNING ${COLUMNS}`,
      [
        input.requestId,
        input.doctorUserId,
        input.reason,
        input.membershipId ?? null,
      ],
    );
    if (rows.length === 0) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  /**
   * Guarded transition `approved` -> `sent_to_pharmacy`. Same SQL
   * UPDATE bundles both: the inbox row is created inside the same
   * service-level transaction, so a rollback unwinds both.
   */
  async setSecuredArtifactId(
    input: { requestId: string; securedArtifactId: string },
    runner: Querier = postgresService,
  ): Promise<RefillRequest | null> {
    const { rows } = await runner.query(
      `UPDATE refill_requests
          SET secured_artifact_id = $2
        WHERE id = $1
          AND status = 'approved'
        RETURNING ${COLUMNS}`,
      [input.requestId, input.securedArtifactId],
    );
    if (rows.length === 0) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  /**
   * Cancel pending doctor approvals when the parent prescription secured layer
   * is fully revoked (unused refill authorizations only).
   */
  async cancelPendingForPrescription(
    prescriptionId: string,
    runner: Querier = postgresService,
  ): Promise<string[]> {
    const { rows } = await runner.query(
      `UPDATE refill_requests rr
          SET status = 'cancelled'
         FROM recurring_prescription_plans rpp
        WHERE rr.recurring_plan_id = rpp.id
          AND rpp.prescription_id = $1
          AND rr.status = 'pending_doctor_approval'
        RETURNING rr.id::text AS id`,
      [prescriptionId],
    );
    return (rows as { id: string }[]).map((r) => String(r.id));
  }

  async markSentToPharmacy(
    requestId: string,
    runner: Querier = postgresService,
  ): Promise<RefillRequest | null> {
    const { rows } = await runner.query(
      `UPDATE refill_requests
          SET status = 'sent_to_pharmacy'
        WHERE id = $1
          AND status = 'approved'
        RETURNING ${COLUMNS}`,
      [requestId],
    );
    if (rows.length === 0) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  /**
   * Future-PR helper: `sent_to_pharmacy` -> `fulfilled` (when the
   * resulting pharmacy_order completes). Included now so the
   * service-layer plumbing is in place and the column is wired.
   */
  async markFulfilled(
    input: { requestId: string; resultingOrderId: string },
    runner: Querier = postgresService,
  ): Promise<RefillRequest | null> {
    const { rows } = await runner.query(
      `UPDATE refill_requests
          SET status              = 'fulfilled',
              resulting_order_id  = $2
        WHERE id = $1
          AND status = 'sent_to_pharmacy'
        RETURNING ${COLUMNS}`,
      [input.requestId, input.resultingOrderId],
    );
    if (rows.length === 0) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  /**
   * Patient or system cancels an open request before approval. Any
   * non-terminal status may transition to `cancelled`.
   */
  /**
   * Persist follow-up requested (pending_doctor_approval only).
   * Idempotent when already follow_up_requested.
   */
  async markFollowUpRequested(
    input: {
      requestId: string;
      doctorUserId: string;
      membershipId: string;
      note?: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<RefillRequest | null> {
    const { rows } = await runner.query(
      `UPDATE refill_requests
          SET review_status = 'follow_up_requested',
              follow_up_requested_at = COALESCE(follow_up_requested_at, now()),
              reviewed_by_user_id = $2,
              reviewed_by_membership_id = $3,
              reviewed_at = now(),
              review_note = CASE
                WHEN $4::text IS NOT NULL AND btrim($4::text) <> '' THEN btrim($4::text)
                ELSE review_note
              END
        WHERE id = $1
          AND status = 'pending_doctor_approval'
          AND review_status IN ('pending_review', 'follow_up_requested')
        RETURNING ${COLUMNS}`,
      [
        input.requestId,
        input.doctorUserId,
        input.membershipId,
        input.note ?? null,
      ],
    );
    if (rows.length === 0) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  /**
   * Persist manual review required (pending_doctor_approval only).
   * Idempotent when already manual_review_required.
   */
  async markManualReviewRequired(
    input: {
      requestId: string;
      doctorUserId: string;
      membershipId: string;
      note?: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<RefillRequest | null> {
    const { rows } = await runner.query(
      `UPDATE refill_requests
          SET review_status = 'manual_review_required',
              manual_review_required_at = COALESCE(manual_review_required_at, now()),
              reviewed_by_user_id = $2,
              reviewed_by_membership_id = $3,
              reviewed_at = now(),
              review_note = CASE
                WHEN $4::text IS NOT NULL AND btrim($4::text) <> '' THEN btrim($4::text)
                ELSE review_note
              END
        WHERE id = $1
          AND status = 'pending_doctor_approval'
          AND review_status IN (
            'pending_review',
            'follow_up_requested',
            'manual_review_required'
          )
        RETURNING ${COLUMNS}`,
      [
        input.requestId,
        input.doctorUserId,
        input.membershipId,
        input.note ?? null,
      ],
    );
    if (rows.length === 0) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  async updateReviewNote(
    input: {
      requestId: string;
      doctorUserId: string;
      membershipId: string;
      note: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<RefillRequest | null> {
    const { rows } = await runner.query(
      `UPDATE refill_requests
          SET review_note = $4,
              reviewed_by_user_id = $2,
              reviewed_by_membership_id = $3,
              reviewed_at = now()
        WHERE id = $1
          AND status = 'pending_doctor_approval'
        RETURNING ${COLUMNS}`,
      [
        input.requestId,
        input.doctorUserId,
        input.membershipId,
        input.note,
      ],
    );
    if (rows.length === 0) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  async markCancelled(
    requestId: string,
    runner: Querier = postgresService,
  ): Promise<RefillRequest | null> {
    const placeholders = NON_TERMINAL_STATUSES.map((_, i) => `$${i + 2}`)
      .join(", ");
    const { rows } = await runner.query(
      `UPDATE refill_requests
          SET status = 'cancelled'
        WHERE id = $1
          AND status IN (${placeholders})
        RETURNING ${COLUMNS}`,
      [requestId, ...NON_TERMINAL_STATUSES],
    );
    if (rows.length === 0) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }
}

export const refillRequestRepository = new RefillRequestRepository();

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

function toIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function rowToRequest(row: Record<string, unknown>): RefillRequest {
  return {
    id: String(row.id),
    recurringPlanId: String(row.recurring_plan_id),
    prescriptionItemId: String(row.prescription_item_id),
    patientId: String(row.patient_id),
    triggeredBy: String(row.triggered_by) as RefillTriggeredBy,
    status: String(row.status) as RefillRequestStatus,
    reviewStatus: String(row.review_status ?? "pending_review") as
      RefillRequestReviewStatus,
    reviewNote: row.review_note == null ? null : String(row.review_note),
    reviewedByUserId: row.reviewed_by_user_id == null
      ? null
      : String(row.reviewed_by_user_id),
    reviewedByMembershipId: row.reviewed_by_membership_id == null
      ? null
      : String(row.reviewed_by_membership_id),
    reviewedAt: toIso(row.reviewed_at),
    followUpRequestedAt: toIso(row.follow_up_requested_at),
    manualReviewRequiredAt: toIso(row.manual_review_required_at),
    pharmacyTenantId: row.pharmacy_tenant_id == null
      ? null
      : String(row.pharmacy_tenant_id),
    resultingOrderId: row.resulting_order_id == null
      ? null
      : String(row.resulting_order_id),
    doctorDecisionUserId: row.doctor_decision_user_id == null
      ? null
      : String(row.doctor_decision_user_id),
    doctorDecisionAt: toIso(row.doctor_decision_at),
    doctorRejectionReason: row.doctor_rejection_reason == null
      ? null
      : String(row.doctor_rejection_reason),
    securedArtifactId: row.secured_artifact_id == null
      ? null
      : String(row.secured_artifact_id),
    createdAt: toIso(row.created_at) ?? "",
    updatedAt: toIso(row.updated_at) ?? "",
  };
}
