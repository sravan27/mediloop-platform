import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";

type Querier = Pick<QueryRunner, "query">;

export interface StockLowStockAlertRow {
  stockItemId: string;
  pharmacyTenantId: string;
  active: boolean;
  reorderProposalId: string | null;
  firstDetectedAt: string;
  lastNotifiedAt: string;
  clearedAt: string | null;
}

export class StockLowStockAlertRepository {
  async findActiveForStockItem(
    stockItemId: string,
    runner: Querier = postgresService,
  ): Promise<StockLowStockAlertRow | null> {
    const { rows } = await runner.query(
      `SELECT
         stock_item_id::text           AS stock_item_id,
         pharmacy_tenant_id::text      AS pharmacy_tenant_id,
         active,
         reorder_proposal_id::text     AS reorder_proposal_id,
         first_detected_at,
         last_notified_at,
         cleared_at
       FROM stock_low_stock_alerts
       WHERE stock_item_id = $1
         AND active = true`,
      [stockItemId],
    );
    if (rows.length === 0) return null;
    return rowToAlert(rows[0] as Record<string, unknown>);
  }

  /**
   * Insert a new active alert. Returns null when an active alert already exists.
   */
  async tryInsertActive(
    input: {
      stockItemId: string;
      pharmacyTenantId: string;
      reorderProposalId: string;
      notifiedAt: string;
    },
    runner: Querier = postgresService,
  ): Promise<StockLowStockAlertRow | null> {
    const { rows } = await runner.query(
      `INSERT INTO stock_low_stock_alerts (
         stock_item_id,
         pharmacy_tenant_id,
         active,
         reorder_proposal_id,
         first_detected_at,
         last_notified_at
       )
       SELECT $1, $2, true, $3, $4::timestamptz, $4::timestamptz
        WHERE NOT EXISTS (
          SELECT 1
            FROM stock_low_stock_alerts
           WHERE stock_item_id = $1
             AND active = true
        )
       RETURNING
         stock_item_id::text           AS stock_item_id,
         pharmacy_tenant_id::text      AS pharmacy_tenant_id,
         active,
         reorder_proposal_id::text     AS reorder_proposal_id,
         first_detected_at,
         last_notified_at,
         cleared_at`,
      [
        input.stockItemId,
        input.pharmacyTenantId,
        input.reorderProposalId,
        input.notifiedAt,
      ],
    );
    if (rows.length === 0) return null;
    return rowToAlert(rows[0] as Record<string, unknown>);
  }

  async clearActive(
    stockItemId: string,
    clearedAt: string,
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `UPDATE stock_low_stock_alerts
          SET active = false,
              cleared_at = $2::timestamptz
        WHERE stock_item_id = $1
          AND active = true`,
      [stockItemId, clearedAt],
    );
  }
}

function rowToAlert(row: Record<string, unknown>): StockLowStockAlertRow {
  return {
    stockItemId: String(row.stock_item_id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    active: Boolean(row.active),
    reorderProposalId: row.reorder_proposal_id == null
      ? null
      : String(row.reorder_proposal_id),
    firstDetectedAt: String(row.first_detected_at),
    lastNotifiedAt: String(row.last_notified_at),
    clearedAt: row.cleared_at == null ? null : String(row.cleared_at),
  };
}

export const stockLowStockAlertRepository = new StockLowStockAlertRepository();
