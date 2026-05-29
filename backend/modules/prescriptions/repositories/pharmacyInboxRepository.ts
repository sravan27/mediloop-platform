import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  CreatePharmacyInboxInput,
  PharmacyInboxItem,
  PharmacyInboxStatus,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

/**
 * Data-access layer for `pharmacy_prescription_inbox`. The table is
 * one row per (prescription, pharmacy) pair — patient-driven routing
 * is the only writer in Phase 2 PR 3.
 *
 * The repository stays infrastructural — no role checks, no audit
 * writes, no event emission. All policy is enforced in
 * `PrescriptionRoutingService` and `PharmacyInboxService`.
 *
 * `markAccepted` / `markRejected` use `WHERE status='received'` so
 * concurrent accept/reject calls cannot race; a losing racer sees a
 * `null` return and the service surfaces it as 409.
 */
export class PharmacyInboxRepository {
  /**
   * Insert a new inbox row. Caller is expected to have already
   * verified that no row exists for the same (prescription_id,
   * pharmacy_tenant_id), but the UNIQUE constraint serves as
   * belt-and-braces: a colliding insert raises `unique_violation`
   * (SQLSTATE 23505), which the service maps to 409.
   */
  async create(
    input: CreatePharmacyInboxInput,
    runner: Querier = postgresService,
  ): Promise<PharmacyInboxItem> {
    const inboxSource = input.inboxSource ?? "patient_routing";
    const { rows } = await runner.query(
      `INSERT INTO pharmacy_prescription_inbox (
         prescription_id,
         pharmacy_tenant_id,
         sent_by_user_id,
         routed_by_membership_id,
         patient_id,
         status,
         inbox_source,
         shortage_transfer_request_id
       )
       VALUES ($1, $2, $3, $4, $5, 'received', $6, $7)
       RETURNING ${INBOX_COLUMNS}`,
      [
        input.prescriptionId,
        input.pharmacyTenantId,
        input.routedByUserId,
        input.routedByMembershipId,
        input.patientId,
        inboxSource,
        input.shortageTransferRequestId ?? null,
      ],
    );
    return rowToInbox(rows[0] as Record<string, unknown>);
  }

  /**
   * Create a shortage-transfer inbox row at the target pharmacy, or
   * reactivate a previously rejected row for the same (Rx, pharmacy).
   */
  async createOrReactivateForShortageTransfer(
    input: CreatePharmacyInboxInput & { shortageTransferRequestId: string },
    runner: Querier = postgresService,
  ): Promise<PharmacyInboxItem> {
    const existing = await this.findByPrescriptionAndPharmacy(
      input.prescriptionId,
      input.pharmacyTenantId,
    );
    if (existing) {
      if (existing.status === "rejected") {
        const { rows } = await runner.query(
          `UPDATE pharmacy_prescription_inbox
              SET status = 'received',
                  sent_by_user_id = $3,
                  routed_by_membership_id = $4,
                  patient_id = $5,
                  inbox_source = 'shortage_transfer',
                  shortage_transfer_request_id = $6,
                  rejected_at = NULL,
                  rejected_by_membership_id = NULL,
                  rejection_reason = NULL,
                  updated_at = now()
            WHERE id = $1
              AND pharmacy_tenant_id = $2
              AND status = 'rejected'
            RETURNING ${INBOX_COLUMNS}`,
          [
            existing.id,
            input.pharmacyTenantId,
            input.routedByUserId,
            input.routedByMembershipId,
            input.patientId,
            input.shortageTransferRequestId,
          ],
        );
        if (rows.length) {
          return rowToInbox(rows[0] as Record<string, unknown>);
        }
      }
      if (
        existing.status === "received" &&
        existing.inboxSource === "shortage_transfer"
      ) {
        return existing;
      }
      throw new Error("inbox_conflict_for_transfer");
    }
    return await this.create(
      {
        ...input,
        inboxSource: "shortage_transfer",
        shortageTransferRequestId: input.shortageTransferRequestId,
      },
      runner,
    );
  }

  async findById(id: string): Promise<PharmacyInboxItem | null> {
    const { rows } = await postgresService.query(
      `SELECT ${INBOX_COLUMNS}
         FROM pharmacy_prescription_inbox
        WHERE id = $1
        LIMIT 1`,
      [id],
    );
    if (rows.length === 0) return null;
    return rowToInbox(rows[0] as Record<string, unknown>);
  }

  /**
   * Lookup by the unique (prescription_id, pharmacy_tenant_id) pair.
   * Used by the routing service for the duplicate-routing check.
   */
  async findByPrescriptionAndPharmacy(
    prescriptionId: string,
    pharmacyTenantId: string,
  ): Promise<PharmacyInboxItem | null> {
    const { rows } = await postgresService.query(
      `SELECT ${INBOX_COLUMNS}
         FROM pharmacy_prescription_inbox
        WHERE prescription_id = $1
          AND pharmacy_tenant_id = $2
        LIMIT 1`,
      [prescriptionId, pharmacyTenantId],
    );
    if (rows.length === 0) return null;
    return rowToInbox(rows[0] as Record<string, unknown>);
  }

  /**
   * "Has any pharmacy already taken responsibility for this
   * prescription?" — returns the first row whose status is one of the
   * forward-progress states (accepted, preparing, ready, dispensed).
   *
   * Used by the routing service to block routing-to-a-second-pharmacy
   * once one has accepted. A `rejected` row does NOT count, so the
   * patient can re-route after a refusal.
   */
  async findActiveAcceptedRow(
    prescriptionId: string,
  ): Promise<PharmacyInboxItem | null> {
    const { rows } = await postgresService.query(
      `SELECT ${INBOX_COLUMNS}
         FROM pharmacy_prescription_inbox
        WHERE prescription_id = $1
          AND status IN ('accepted', 'preparing', 'ready', 'dispensed')
        LIMIT 1`,
      [prescriptionId],
    );
    if (rows.length === 0) return null;
    return rowToInbox(rows[0] as Record<string, unknown>);
  }

  /**
   * Pharmacy-side list: every inbox row for the actor's pharmacy
   * tenant, newest first. Optional status filter (single value).
   *
   * No cursor pagination in this PR — pharmacy inboxes are expected
   * to be small (tens of rows at most for a single pharmacy in a
   * day). A limit cap is enforced server-side to avoid runaway
   * responses; cursor pagination can be bolted on in a follow-up
   * once we see real-world volumes.
   */
  async listForPharmacy(
    pharmacyTenantId: string,
    options: {
      limit: number;
      status?: PharmacyInboxStatus | null;
    },
  ): Promise<PharmacyInboxItem[]> {
    const params: unknown[] = [pharmacyTenantId];
    let sql = `
      SELECT ${INBOX_COLUMNS}
        FROM pharmacy_prescription_inbox
       WHERE pharmacy_tenant_id = $1
    `;
    if (options.status) {
      params.push(options.status);
      sql += `   AND status = $${params.length}\n`;
    }
    params.push(options.limit);
    sql += `   ORDER BY created_at DESC
       LIMIT $${params.length}`;

    const { rows } = await postgresService.query(sql, params);
    return (rows as Record<string, unknown>[]).map(rowToInbox);
  }

  async markAccepted(
    id: string,
    input: {
      acceptedAt: string;
      acceptedByMembershipId: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<PharmacyInboxItem | null> {
    const { rows } = await runner.query(
      `UPDATE pharmacy_prescription_inbox
          SET status = 'accepted',
              accepted_at = $2::timestamptz,
              accepted_by_membership_id = $3
        WHERE id = $1
          AND status = 'received'
        RETURNING ${INBOX_COLUMNS}`,
      [id, input.acceptedAt, input.acceptedByMembershipId],
    );
    if (rows.length === 0) return null;
    return rowToInbox(rows[0] as Record<string, unknown>);
  }

  async markRejected(
    id: string,
    input: {
      rejectedAt: string;
      rejectedByMembershipId: string | null;
      reason: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<PharmacyInboxItem | null> {
    const { rows } = await runner.query(
      `UPDATE pharmacy_prescription_inbox
          SET status = 'rejected',
              rejected_at = $2::timestamptz,
              rejected_by_membership_id = $3,
              rejection_reason = $4
        WHERE id = $1
          AND status = 'received'
        RETURNING ${INBOX_COLUMNS}`,
      [
        id,
        input.rejectedAt,
        input.rejectedByMembershipId,
        input.reason,
      ],
    );
    if (rows.length === 0) return null;
    return rowToInbox(rows[0] as Record<string, unknown>);
  }

  /**
   * Phase 2 PR 4 — guarded `accepted -> preparing` transition.
   * Stamps `preparation_started_at` and the acting membership in
   * the same UPDATE so the audit trail and the row stay in sync.
   *
   * Returns `null` when no row matches the (id, status='accepted')
   * pair — caller surfaces as 409 `concurrent_status_change` (or
   * `invalid_inbox_status` if the row pre-check already covered it).
   */
  async markPreparing(
    id: string,
    input: {
      preparationStartedAt: string;
      preparationStartedByMembershipId: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<PharmacyInboxItem | null> {
    const { rows } = await runner.query(
      `UPDATE pharmacy_prescription_inbox
          SET status = 'preparing',
              preparation_started_at = $2::timestamptz,
              preparation_started_by_membership_id = $3
        WHERE id = $1
          AND status = 'accepted'
        RETURNING ${INBOX_COLUMNS}`,
      [
        id,
        input.preparationStartedAt,
        input.preparationStartedByMembershipId,
      ],
    );
    if (rows.length === 0) return null;
    return rowToInbox(rows[0] as Record<string, unknown>);
  }
}

const INBOX_COLUMNS = `
  id::text                                       AS id,
  prescription_id::text                          AS prescription_id,
  pharmacy_tenant_id::text                       AS pharmacy_tenant_id,
  sent_by_user_id::text                          AS sent_by_user_id,
  routed_by_membership_id::text                  AS routed_by_membership_id,
  patient_id::text                               AS patient_id,
  status,
  created_at,
  viewed_at,
  accepted_at,
  accepted_by_membership_id::text                AS accepted_by_membership_id,
  rejected_at,
  rejected_by_membership_id::text                AS rejected_by_membership_id,
  rejection_reason,
  preparation_started_at,
  preparation_started_by_membership_id::text     AS preparation_started_by_membership_id,
  refill_request_id::text                        AS refill_request_id,
  inbox_source,
  shortage_transfer_request_id::text             AS shortage_transfer_request_id,
  updated_at
`;

function rowToInbox(row: Record<string, unknown>): PharmacyInboxItem {
  return {
    id: String(row.id),
    prescriptionId: String(row.prescription_id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    sentByUserId: String(row.sent_by_user_id),
    routedByMembershipId:
      row.routed_by_membership_id == null
        ? null
        : String(row.routed_by_membership_id),
    patientId: row.patient_id == null ? null : String(row.patient_id),
    status: row.status as PharmacyInboxStatus,
    createdAt: toIso(row.created_at) ?? "",
    viewedAt: toIso(row.viewed_at),
    acceptedAt: toIso(row.accepted_at),
    acceptedByMembershipId:
      row.accepted_by_membership_id == null
        ? null
        : String(row.accepted_by_membership_id),
    rejectedAt: toIso(row.rejected_at),
    rejectedByMembershipId:
      row.rejected_by_membership_id == null
        ? null
        : String(row.rejected_by_membership_id),
    rejectionReason:
      row.rejection_reason == null ? null : String(row.rejection_reason),
    preparationStartedAt: toIso(row.preparation_started_at),
    preparationStartedByMembershipId:
      row.preparation_started_by_membership_id == null
        ? null
        : String(row.preparation_started_by_membership_id),
    refillRequestId: row.refill_request_id == null
      ? null
      : String(row.refill_request_id),
    inboxSource: (row.inbox_source ?? "patient_routing") as PharmacyInboxItem["inboxSource"],
    shortageTransferRequestId: row.shortage_transfer_request_id == null
      ? null
      : String(row.shortage_transfer_request_id),
    updatedAt: toIso(row.updated_at) ?? "",
  };
}

function toIso(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export const pharmacyInboxRepository = new PharmacyInboxRepository();
