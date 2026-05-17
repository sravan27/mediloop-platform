import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  NormalisedOrderLine,
  PatientOrderListItem,
  PharmacyOrder,
  PharmacyOrderItem,
  PharmacyOrderItemStatus,
  PharmacyOrderStatus,
  PatientChoice,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

/**
 * Data-access layer for `pharmacy_orders` and `pharmacy_order_items`.
 *
 * Scope (Phase 2 PR 5):
 *   - Find / create the single OPEN order for a (prescription,
 *     pharmacy) pair. The partial-unique index on the table
 *     guarantees at most one OPEN row, which drives idempotent
 *     basket assembly.
 *   - UPSERT a single basket line on the matching order, keyed by
 *     (order_id, prescription_item_id). Used in a loop by the
 *     assembly service.
 *   - Stamp `assembled_at` / `assembled_by_membership_id` after the
 *     line upserts.
 *   - List items.
 *
 * No business rules. No audit. No outbox. The `Order Assembly
 * Service` orchestrates those concerns inside `withTransaction`.
 */

const ORDER_COLUMNS = `
  id::text                                AS id,
  prescription_id::text                   AS prescription_id,
  refill_request_id::text                 AS refill_request_id,
  pharmacy_tenant_id::text                AS pharmacy_tenant_id,
  created_by_membership_id::text          AS created_by_membership_id,
  patient_id::text                        AS patient_id,
  status,
  partial_order_reason,
  payment_id::text                        AS payment_id,
  total_amount,
  reimbursed_amount,
  patient_due_amount,
  currency_code,
  assembled_at,
  assembled_by_membership_id::text        AS assembled_by_membership_id,
  locked_for_payment_at,
  locked_by_membership_id::text           AS locked_by_membership_id,
  created_at,
  updated_at,
  paid_at,
  cancelled_at,
  cancellation_reason
`;

const ITEM_COLUMNS = `
  id::text                                AS id,
  order_id::text                          AS order_id,
  prescription_item_id::text              AS prescription_item_id,
  stock_item_id::text                     AS stock_item_id,
  dispensed_medication_code,
  dispensed_medication_name,
  is_generic_substitution,
  quantity,
  unit_price,
  reimbursement_rate,
  status,
  unavailable_reason,
  patient_choice,
  created_at
`;

export class PharmacyOrderRepository {
  /**
   * Returns the single OPEN order for the (prescription, pharmacy)
   * pair, or null when none exists. "Open" is defined by the partial
   * unique index in migration_079: status IN ('draft',
   * 'awaiting_patient_confirmation', 'awaiting_payment').
   *
   * Used by the assembly service to decide between INSERT (no
   * existing order) and UPDATE (existing draft → idempotent
   * re-assemble).
   */
  async findOpenByPrescriptionAndPharmacy(
    prescriptionId: string,
    pharmacyTenantId: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyOrder | null> {
    const { rows } = await runner.query(
      `SELECT ${ORDER_COLUMNS}
         FROM pharmacy_orders
        WHERE prescription_id = $1
          AND pharmacy_tenant_id = $2
          AND status IN (
            'draft',
            'awaiting_patient_confirmation',
            'awaiting_payment'
          )
        LIMIT 1`,
      [prescriptionId, pharmacyTenantId],
    );
    if (rows.length === 0) return null;
    return rowToOrder(rows[0] as Record<string, unknown>);
  }

  /**
   * Insert a fresh draft order. Relies on the partial unique index
   * for race protection — a concurrent caller would hit
   * `unique_violation` (SQLSTATE 23505), which the service maps to
   * 409 `concurrent_assembly`.
   */
  async createDraft(
    input: {
      prescriptionId: string;
      pharmacyTenantId: string;
      patientId: string;
      createdByMembershipId: string | null;
      currencyCode?: string;
    },
    runner: Querier = postgresService,
  ): Promise<PharmacyOrder> {
    const { rows } = await runner.query(
      `INSERT INTO pharmacy_orders (
         prescription_id,
         pharmacy_tenant_id,
         patient_id,
         created_by_membership_id,
         currency_code,
         status
       )
       VALUES ($1, $2, $3, $4, COALESCE($5, 'EUR'), 'draft')
       RETURNING ${ORDER_COLUMNS}`,
      [
        input.prescriptionId,
        input.pharmacyTenantId,
        input.patientId,
        input.createdByMembershipId,
        input.currencyCode ?? null,
      ],
    );
    return rowToOrder(rows[0] as Record<string, unknown>);
  }

  /**
   * UPSERT a single line. Uniqueness is on `(order_id,
   * prescription_item_id)` (idx_pharmacy_order_items_unique_per_prescription_item).
   *
   * The UPDATE half deliberately rewrites every mutable column — the
   * basket is a full snapshot, so a re-assemble where the pharmacist
   * changed the kind / quantity / stockItem should leave no stale
   * data on the row.
   */
  async upsertItem(
    orderId: string,
    line: NormalisedOrderLine,
    runner: Querier = postgresService,
  ): Promise<PharmacyOrderItem> {
    const { rows } = await runner.query(
      `INSERT INTO pharmacy_order_items (
         order_id,
         prescription_item_id,
         stock_item_id,
         dispensed_medication_code,
         dispensed_medication_name,
         is_generic_substitution,
         quantity,
         unit_price,
         reimbursement_rate,
         status,
         unavailable_reason,
         patient_choice
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
       )
       ON CONFLICT (order_id, prescription_item_id) DO UPDATE
         SET stock_item_id              = EXCLUDED.stock_item_id,
             dispensed_medication_code  = EXCLUDED.dispensed_medication_code,
             dispensed_medication_name  = EXCLUDED.dispensed_medication_name,
             is_generic_substitution    = EXCLUDED.is_generic_substitution,
             quantity                   = EXCLUDED.quantity,
             unit_price                 = EXCLUDED.unit_price,
             reimbursement_rate         = EXCLUDED.reimbursement_rate,
             status                     = EXCLUDED.status,
             unavailable_reason         = EXCLUDED.unavailable_reason,
             patient_choice             = EXCLUDED.patient_choice
       RETURNING ${ITEM_COLUMNS}`,
      [
        orderId,
        line.prescriptionItemId,
        line.stockItemId,
        line.dispensedMedicationCode,
        line.dispensedMedicationName,
        line.isGenericSubstitution,
        line.quantity,
        line.unitPrice,
        line.reimbursementRate,
        line.status,
        line.unavailableReason,
        line.patientChoice,
      ],
    );
    return rowToOrderItem(rows[0] as Record<string, unknown>);
  }

  /**
   * Stamps `assembled_at` (server now()) + the acting membership.
   * Always sets `status` back to 'draft' so a re-assemble after a
   * future PR has flipped to `awaiting_payment` would 409 instead of
   * silently rewinding. (We still guard the kind of writes the
   * service performs by status: assemble is only allowed when the
   * order is `draft`.)
   */
  async stampAssembled(
    orderId: string,
    membershipId: string | null,
    runner: Querier = postgresService,
  ): Promise<PharmacyOrder | null> {
    const { rows } = await runner.query(
      `UPDATE pharmacy_orders
          SET assembled_at = now(),
              assembled_by_membership_id = $2
        WHERE id = $1
          AND status = 'draft'
        RETURNING ${ORDER_COLUMNS}`,
      [orderId, membershipId],
    );
    if (rows.length === 0) return null;
    return rowToOrder(rows[0] as Record<string, unknown>);
  }

  /**
   * Patient-scoped list — newest first. SELECT-only; no tenant filter
   * beyond `patient_id` (patients are global users, not workspace
   * members for this read path).
   */
  async listByPatient(
    patientId: string,
    opts: { limit?: number } = {},
    runner: Querier = postgresService,
  ): Promise<PatientOrderListItem[]> {
    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 100);
    const { rows } = await runner.query(
      `SELECT po.id::text                                AS id,
              po.prescription_id::text                   AS prescription_id,
              po.pharmacy_tenant_id::text                AS pharmacy_tenant_id,
              t.name                                     AS pharmacy_display_name,
              po.status,
              po.patient_due_amount,
              po.currency_code,
              po.refill_request_id::text                 AS refill_request_id,
              po.created_at,
              po.locked_for_payment_at,
              po.paid_at
         FROM pharmacy_orders po
         LEFT JOIN tenants t ON t.id = po.pharmacy_tenant_id
        WHERE po.patient_id = $1
        ORDER BY po.created_at DESC
        LIMIT $2`,
      [patientId, limit],
    );
    return (rows as Record<string, unknown>[]).map(rowToPatientListItem);
  }

  async findById(
    id: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyOrder | null> {
    const { rows } = await runner.query(
      `SELECT ${ORDER_COLUMNS} FROM pharmacy_orders WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (rows.length === 0) return null;
    return rowToOrder(rows[0] as Record<string, unknown>);
  }

  /**
   * Atomically transitions a `draft` order to `awaiting_payment`,
   * snapshotting totals and the locking pharmacist on the row.
   *
   * Guarded WHERE status='draft' so a parallel webhook (PR 6b) or
   * another pharmacist that flipped the row first wins; the losing
   * caller sees null and surfaces 409 invalid_order_status in the
   * service.
   *
   * Pricing-related columns are required arguments (not optional)
   * because the lock action is the canonical moment those numbers
   * become immutable. The service computes them upstream.
   */
  /**
   * Phase 2 PR 6b — Stripe webhook lifecycle.
   *
   * Transition `awaiting_payment` -> `paid`. Guarded WHERE
   * status='awaiting_payment' so:
   *
   *   - a duplicate webhook delivery finds the order already
   *     paid, returns null, and the service treats it as a no-op
   *   - an order that was cancelled / expired between the
   *     webhook arriving and this UPDATE running is left alone
   *     (which is the correct outcome — the patient already
   *     gave up on this session before we found out it succeeded)
   *
   * Also links the `payment_id` (our internal
   * payment_provider_records.id, NOT the Stripe pi_xxx — we keep
   * that in metadata on the payment record itself) so reads can
   * navigate order -> settled payment without a join through
   * provider_record_id.
   *
   * Returns null when no row matched. Service interprets null
   * as a no-op success path.
   */
  async markPaid(
    orderId: string,
    input: { paymentRecordId: string },
    runner: Querier = postgresService,
  ): Promise<PharmacyOrder | null> {
    const { rows } = await runner.query(
      `UPDATE pharmacy_orders
          SET status     = 'paid',
              paid_at    = now(),
              payment_id = $2
        WHERE id = $1
          AND status = 'awaiting_payment'
        RETURNING ${ORDER_COLUMNS}`,
      [orderId, input.paymentRecordId],
    );
    if (rows.length === 0) return null;
    return rowToOrder(rows[0] as Record<string, unknown>);
  }

  async lockForPayment(
    orderId: string,
    input: {
      totalAmount: number;
      reimbursedAmount: number;
      patientDueAmount: number;
      currencyCode: string;
      lockedByMembershipId: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<PharmacyOrder | null> {
    const { rows } = await runner.query(
      `UPDATE pharmacy_orders
          SET status                   = 'awaiting_payment',
              total_amount             = $2,
              reimbursed_amount        = $3,
              patient_due_amount       = $4,
              currency_code            = $5,
              locked_for_payment_at    = now(),
              locked_by_membership_id  = $6
        WHERE id = $1
          AND status = 'draft'
        RETURNING ${ORDER_COLUMNS}`,
      [
        orderId,
        input.totalAmount,
        input.reimbursedAmount,
        input.patientDueAmount,
        input.currencyCode,
        input.lockedByMembershipId,
      ],
    );
    if (rows.length === 0) return null;
    return rowToOrder(rows[0] as Record<string, unknown>);
  }

  /**
   * Fill the `stock_item_id` on an order line at lock-time. Used
   * for kind=exact lines which were created with stock_item_id=NULL
   * during basket assembly (PR #33 doesn't pin a SKU for exact
   * lines). Only updates when the column is currently NULL so
   * generic lines are never silently rewritten.
   */
  async setItemStockAssignment(
    orderItemId: string,
    stockItemId: string,
    unitPrice: number | null,
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `UPDATE pharmacy_order_items
          SET stock_item_id = $2,
              unit_price    = COALESCE(unit_price, $3)
        WHERE id = $1
          AND stock_item_id IS NULL`,
      [orderItemId, stockItemId, unitPrice],
    );
  }

  /**
   * Fill `unit_price` on a line when basket assembly left it null.
   * Idempotent: keeps any pre-existing pharmacist-supplied price.
   */
  async setItemUnitPriceIfMissing(
    orderItemId: string,
    unitPrice: number,
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `UPDATE pharmacy_order_items
          SET unit_price = $2
        WHERE id = $1
          AND unit_price IS NULL`,
      [orderItemId, unitPrice],
    );
  }

  async listItems(orderId: string): Promise<PharmacyOrderItem[]> {
    const { rows } = await postgresService.query(
      `SELECT ${ITEM_COLUMNS}
         FROM pharmacy_order_items
        WHERE order_id = $1
        ORDER BY created_at ASC, id ASC`,
      [orderId],
    );
    return (rows as Record<string, unknown>[]).map(rowToOrderItem);
  }
}

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

function toIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function toNumber(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  const n = Number.parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

function toNullableNumber(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === "number") return v;
  const n = Number.parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
}

function rowToPatientListItem(row: Record<string, unknown>): PatientOrderListItem {
  return {
    id: String(row.id),
    prescriptionId: String(row.prescription_id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    pharmacyDisplayName: row.pharmacy_display_name == null
      ? null
      : String(row.pharmacy_display_name),
    status: row.status as PharmacyOrderStatus,
    patientDueAmount: toNullableNumber(row.patient_due_amount),
    currencyCode: String(row.currency_code ?? "EUR"),
    refillRequestId: row.refill_request_id == null
      ? null
      : String(row.refill_request_id),
    createdAt: toIso(row.created_at) ?? "",
    lockedForPaymentAt: toIso(row.locked_for_payment_at),
    paidAt: toIso(row.paid_at),
  };
}

function rowToOrder(row: Record<string, unknown>): PharmacyOrder {
  return {
    id: String(row.id),
    prescriptionId: String(row.prescription_id),
    refillRequestId: row.refill_request_id == null
      ? null
      : String(row.refill_request_id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    createdByMembershipId: row.created_by_membership_id == null
      ? null
      : String(row.created_by_membership_id),
    patientId: String(row.patient_id),
    status: row.status as PharmacyOrderStatus,
    partialOrderReason: row.partial_order_reason == null
      ? null
      : String(row.partial_order_reason),
    paymentId: row.payment_id == null ? null : String(row.payment_id),
    totalAmount: toNullableNumber(row.total_amount),
    reimbursedAmount: toNullableNumber(row.reimbursed_amount),
    patientDueAmount: toNullableNumber(row.patient_due_amount),
    currencyCode: String(row.currency_code),
    assembledAt: toIso(row.assembled_at),
    assembledByMembershipId: row.assembled_by_membership_id == null
      ? null
      : String(row.assembled_by_membership_id),
    lockedForPaymentAt: toIso(row.locked_for_payment_at),
    lockedByMembershipId: row.locked_by_membership_id == null
      ? null
      : String(row.locked_by_membership_id),
    createdAt: toIso(row.created_at) ?? "",
    updatedAt: toIso(row.updated_at) ?? "",
    paidAt: toIso(row.paid_at),
    cancelledAt: toIso(row.cancelled_at),
    cancellationReason: row.cancellation_reason == null
      ? null
      : String(row.cancellation_reason),
  };
}

function rowToOrderItem(row: Record<string, unknown>): PharmacyOrderItem {
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    prescriptionItemId: String(row.prescription_item_id),
    stockItemId: row.stock_item_id == null ? null : String(row.stock_item_id),
    dispensedMedicationCode: String(row.dispensed_medication_code),
    dispensedMedicationName: String(row.dispensed_medication_name),
    isGenericSubstitution: row.is_generic_substitution === true,
    quantity: toNumber(row.quantity),
    unitPrice: toNullableNumber(row.unit_price),
    reimbursementRate: toNullableNumber(row.reimbursement_rate),
    status: row.status as PharmacyOrderItemStatus,
    unavailableReason: row.unavailable_reason == null
      ? null
      : String(row.unavailable_reason),
    patientChoice: row.patient_choice == null
      ? null
      : (String(row.patient_choice) as PatientChoice),
    createdAt: toIso(row.created_at) ?? "",
  };
}

export const pharmacyOrderRepository = new PharmacyOrderRepository();
