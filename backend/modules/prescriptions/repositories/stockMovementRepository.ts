import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";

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

export const stockMovementRepository = new StockMovementRepository();
