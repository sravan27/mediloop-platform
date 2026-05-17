import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type { StockMovement, StockMovementType } from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

/**
 * Append-only ledger for `stock_movements` (migration_063).
 *
 * The table is INSERT-only by convention; we only expose write
 * methods for the movement types this PR actually emits. PR 6a
 * writes `reserved_for_order` rows at lock-time. PR 6b will add
 * `sold` (on payment success) and `reservation_released` (on
 * cancel / failure).
 *
 * Every reservation row carries:
 *   - stock_item_id     — the specific batch reserved
 *   - quantity_delta    — NEGATIVE (e.g. -10) because the row
 *                         represents stock leaving `available`.
 *                         The downstream "release" row uses the
 *                         opposite sign so cumulative-sum
 *                         reconciliation balances.
 *   - related_order_id  — the pharmacy_order driving the reservation
 *   - actor_user_id     — the pharmacist who locked the order
 *   - reason            — free-text; we use a canonical
 *                         "reserved_for_order:<orderId>" so log
 *                         scraping can find these rows.
 */
export class StockMovementRepository {
  async listBySupplierOrder(
    pharmacyTenantId: string,
    supplierOrderId: string,
    runner: Querier = postgresService,
  ): Promise<StockMovement[]> {
    const { rows } = await runner.query(
      `SELECT
         sm.id::text                    AS id,
         sm.pharmacy_tenant_id::text   AS pharmacy_tenant_id,
         sm.stock_item_id::text        AS stock_item_id,
         sm.movement_type,
         sm.quantity_delta,
         sm.reason,
         sm.related_order_id::text     AS related_order_id,
         sm.related_supplier_order_id::text AS related_supplier_order_id,
         sm.actor_user_id::text        AS actor_user_id,
         sm.metadata,
         sm.created_at
       FROM stock_movements sm
       WHERE sm.pharmacy_tenant_id = $1
         AND sm.related_supplier_order_id = $2
         AND sm.movement_type = 'supplier_order_received'
       ORDER BY sm.created_at ASC`,
      [pharmacyTenantId, supplierOrderId],
    );
    return (rows as Record<string, unknown>[]).map(rowToMovement);
  }

  async listByStockItem(
    pharmacyTenantId: string,
    stockItemId: string,
    limit = 50,
    runner: Querier = postgresService,
  ): Promise<StockMovement[]> {
    const capped = Math.min(Math.max(limit, 1), 200);
    const { rows } = await runner.query(
      `SELECT
         id::text                    AS id,
         pharmacy_tenant_id::text   AS pharmacy_tenant_id,
         stock_item_id::text        AS stock_item_id,
         movement_type,
         quantity_delta,
         reason,
         related_order_id::text     AS related_order_id,
         related_supplier_order_id::text AS related_supplier_order_id,
         actor_user_id::text        AS actor_user_id,
         metadata,
         created_at
       FROM stock_movements
       WHERE pharmacy_tenant_id = $1
         AND stock_item_id = $2
       ORDER BY created_at DESC
       LIMIT $3`,
      [pharmacyTenantId, stockItemId, capped],
    );
    return (rows as Record<string, unknown>[]).map(rowToMovement);
  }

  async insertMovement(
    input: {
      pharmacyTenantId: string;
      stockItemId: string;
      movementType: StockMovementType;
      quantityDelta: number;
      reason: string;
      actorUserId: string | null;
      relatedOrderId?: string | null;
      metadata?: Record<string, unknown>;
    },
    runner: Querier = postgresService,
  ): Promise<StockMovement> {
    const { rows } = await runner.query(
      `INSERT INTO stock_movements (
         pharmacy_tenant_id,
         stock_item_id,
         movement_type,
         quantity_delta,
         reason,
         related_order_id,
         actor_user_id,
         metadata
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
       RETURNING
         id::text                    AS id,
         pharmacy_tenant_id::text   AS pharmacy_tenant_id,
         stock_item_id::text        AS stock_item_id,
         movement_type,
         quantity_delta,
         reason,
         related_order_id::text     AS related_order_id,
         related_supplier_order_id::text AS related_supplier_order_id,
         actor_user_id::text        AS actor_user_id,
         metadata,
         created_at`,
      [
        input.pharmacyTenantId,
        input.stockItemId,
        input.movementType,
        input.quantityDelta,
        input.reason,
        input.relatedOrderId ?? null,
        input.actorUserId,
        JSON.stringify(input.metadata ?? {}),
      ],
    );
    return rowToMovement(rows[0] as Record<string, unknown>);
  }

  async recordReservation(
    input: {
      pharmacyTenantId: string;
      stockItemId: string;
      quantity: number;
      orderId: string;
      actorUserId: string | null;
      metadata?: Record<string, unknown>;
    },
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `INSERT INTO stock_movements (
         pharmacy_tenant_id,
         stock_item_id,
         movement_type,
         quantity_delta,
         reason,
         related_order_id,
         actor_user_id,
         metadata
       )
       VALUES (
         $1,
         $2,
         'reserved_for_order',
         $3,
         $4,
         $5,
         $6,
         $7::jsonb
       )`,
      [
        input.pharmacyTenantId,
        input.stockItemId,
        -Math.abs(input.quantity), // always negative for reservations
        `reserved_for_order:${input.orderId}`,
        input.orderId,
        input.actorUserId,
        JSON.stringify(input.metadata ?? {}),
      ],
    );
  }

  /**
   * Phase 2 PR 6b — record the audit row when a reservation is
   * converted to a dispense on payment success.
   *
   * Inventory effect at this point is ZERO: the quantity was
   * already removed from `quantity_available` when the
   * reservation was created (PR #34), and only moves out of
   * `quantity_reserved` in `finalizeReservation`. So the
   * stock_movements row here has `quantity_delta = 0` — it is an
   * AUDIT-ONLY row that links the prior `reserved_for_order` row
   * to its terminal outcome.
   *
   * Why bother writing it? Because the canonical reconciliation
   * query for "what happened to reservation X" is "find all
   * stock_movements WHERE related_order_id = X ORDER BY
   * created_at". Without a sold row, the audit trail ends at
   * "reserved" with no terminal state, which is exactly the
   * ambiguity we want to avoid.
   *
   * movement_type is `sold` (the catalog supports it; see
   * migration_063) and reason is the canonical
   * `dispensed_for_paid_order:<orderId>` so log scraping can
   * find these rows.
   */
  async recordDispensed(
    input: {
      pharmacyTenantId: string;
      stockItemId: string;
      quantity: number;
      orderId: string;
      paymentRecordId: string;
      metadata?: Record<string, unknown>;
    },
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `INSERT INTO stock_movements (
         pharmacy_tenant_id,
         stock_item_id,
         movement_type,
         quantity_delta,
         reason,
         related_order_id,
         actor_user_id,
         metadata
       )
       VALUES (
         $1,
         $2,
         'sold',
         0,
         $3,
         $4,
         NULL,
         $5::jsonb
       )`,
      [
        input.pharmacyTenantId,
        input.stockItemId,
        `dispensed_for_paid_order:${input.orderId}`,
        input.orderId,
        JSON.stringify({
          ...(input.metadata ?? {}),
          paymentRecordId: input.paymentRecordId,
          quantityDispensed: input.quantity,
        }),
      ],
    );
  }

  /**
   * Phase 2 PR 6b — record the audit row when a reservation is
   * released back into available stock on payment failure /
   * checkout expiry.
   *
   *   quantity_delta = +qty   (positive: stock returning to the
   *                            available pool, mirror image of
   *                            the negative reservation row)
   *   movement_type  = 'reservation_released'
   *
   * Cumulative sum of `quantity_delta` for a given stock_item
   * should always equal `quantity_available - initial_stock`,
   * which is the canonical reconciliation invariant.
   */
  async recordSupplierOrderReceived(
    input: {
      pharmacyTenantId: string;
      stockItemId: string;
      quantity: number;
      supplierOrderId: string;
      supplierOrderItemId: string;
      actorUserId: string | null;
      metadata?: Record<string, unknown>;
    },
    runner: Querier = postgresService,
  ): Promise<StockMovement> {
    const qty = Math.abs(input.quantity);
    const { rows } = await runner.query(
      `INSERT INTO stock_movements (
         pharmacy_tenant_id,
         stock_item_id,
         movement_type,
         quantity_delta,
         reason,
         related_supplier_order_id,
         actor_user_id,
         metadata
       )
       VALUES ($1, $2, 'supplier_order_received', $3, $4, $5, $6, $7::jsonb)
       RETURNING
         id::text                    AS id,
         pharmacy_tenant_id::text   AS pharmacy_tenant_id,
         stock_item_id::text        AS stock_item_id,
         movement_type,
         quantity_delta,
         reason,
         related_order_id::text     AS related_order_id,
         related_supplier_order_id::text AS related_supplier_order_id,
         actor_user_id::text        AS actor_user_id,
         metadata,
         created_at`,
      [
        input.pharmacyTenantId,
        input.stockItemId,
        qty,
        `supplier_order_received:${input.supplierOrderId}`,
        input.supplierOrderId,
        input.actorUserId,
        JSON.stringify({
          ...(input.metadata ?? {}),
          supplierOrderItemId: input.supplierOrderItemId,
          quantityReceived: qty,
        }),
      ],
    );
    return rowToMovement(rows[0] as Record<string, unknown>);
  }

  async recordReleased(
    input: {
      pharmacyTenantId: string;
      stockItemId: string;
      quantity: number;
      orderId: string;
      reason: "payment_failed" | "checkout_expired" | "manual_release";
      metadata?: Record<string, unknown>;
    },
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `INSERT INTO stock_movements (
         pharmacy_tenant_id,
         stock_item_id,
         movement_type,
         quantity_delta,
         reason,
         related_order_id,
         actor_user_id,
         metadata
       )
       VALUES (
         $1,
         $2,
         'reservation_released',
         $3,
         $4,
         $5,
         NULL,
         $6::jsonb
       )`,
      [
        input.pharmacyTenantId,
        input.stockItemId,
        Math.abs(input.quantity), // positive: stock coming back
        `reservation_released:${input.reason}:${input.orderId}`,
        input.orderId,
        JSON.stringify(input.metadata ?? {}),
      ],
    );
  }
}

function rowToMovement(row: Record<string, unknown>): StockMovement {
  const metadata = row.metadata;
  return {
    id: String(row.id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    stockItemId: String(row.stock_item_id),
    movementType: row.movement_type as StockMovement["movementType"],
    quantityDelta: toNumber(row.quantity_delta),
    reason: String(row.reason),
    relatedOrderId: row.related_order_id == null
      ? null
      : String(row.related_order_id),
    relatedSupplierOrderId: row.related_supplier_order_id == null
      ? null
      : String(row.related_supplier_order_id),
    actorUserId: row.actor_user_id == null ? null : String(row.actor_user_id),
    metadata: typeof metadata === "object" && metadata !== null &&
        !Array.isArray(metadata)
      ? metadata as Record<string, unknown>
      : {},
    createdAt: toIso(row.created_at) ?? "",
  };
}

function toNumber(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  const n = Number.parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

export const stockMovementRepository = new StockMovementRepository();
