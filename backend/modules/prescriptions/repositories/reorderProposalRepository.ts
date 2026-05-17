import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  ReorderProposal,
  ReorderProposalListItem,
  ReorderProposalStatus,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

export interface ReorderProposalListFilters {
  status?: ReorderProposalStatus | null;
  limit?: number;
  offset?: number;
}

export class ReorderProposalRepository {
  async listForPharmacy(
    pharmacyTenantId: string,
    filters: ReorderProposalListFilters = {},
    runner: Querier = postgresService,
  ): Promise<ReorderProposalListItem[]> {
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);
    const offset = Math.max(filters.offset ?? 0, 0);
    const params: unknown[] = [pharmacyTenantId];
    let statusClause = "";
    if (filters.status) {
      params.push(filters.status);
      statusClause = ` AND rp.status = $${params.length}`;
    }
    params.push(limit, offset);

    const { rows } = await runner.query(
      `SELECT
         rp.id::text                         AS id,
         rp.pharmacy_tenant_id::text         AS pharmacy_tenant_id,
         rp.stock_item_id::text              AS stock_item_id,
         rp.suggested_quantity,
         rp.reason,
         rp.status,
         rp.approved_by_user_id::text        AS approved_by_user_id,
         rp.approved_at,
         rp.rejected_at,
         rp.rejection_reason,
         rp.resulting_supplier_order_id::text AS resulting_supplier_order_id,
         rp.created_at,
         psi.medication_code,
         psi.medication_code_system,
         psi.medication_name
       FROM reorder_proposals rp
       JOIN pharmacy_stock_items psi
         ON psi.id = rp.stock_item_id
        AND psi.pharmacy_tenant_id = rp.pharmacy_tenant_id
       WHERE rp.pharmacy_tenant_id = $1
         ${statusClause}
       ORDER BY rp.created_at DESC
       LIMIT $${params.length - 1}
       OFFSET $${params.length}`,
      params,
    );
    return (rows as Record<string, unknown>[]).map(rowToListItem);
  }

  async findByIdForPharmacy(
    proposalId: string,
    pharmacyTenantId: string,
    runner: Querier = postgresService,
  ): Promise<ReorderProposalListItem | null> {
    const { rows } = await runner.query(
      `SELECT
         rp.id::text                         AS id,
         rp.pharmacy_tenant_id::text         AS pharmacy_tenant_id,
         rp.stock_item_id::text              AS stock_item_id,
         rp.suggested_quantity,
         rp.reason,
         rp.status,
         rp.approved_by_user_id::text        AS approved_by_user_id,
         rp.approved_at,
         rp.rejected_at,
         rp.rejection_reason,
         rp.resulting_supplier_order_id::text AS resulting_supplier_order_id,
         rp.created_at,
         psi.medication_code,
         psi.medication_code_system,
         psi.medication_name
       FROM reorder_proposals rp
       JOIN pharmacy_stock_items psi
         ON psi.id = rp.stock_item_id
        AND psi.pharmacy_tenant_id = rp.pharmacy_tenant_id
       WHERE rp.id = $1
         AND rp.pharmacy_tenant_id = $2`,
      [proposalId, pharmacyTenantId],
    );
    if (rows.length === 0) return null;
    return rowToListItem(rows[0] as Record<string, unknown>);
  }

  /**
   * pending → ordered with approval metadata and supplier order link.
   */
  async markOrdered(
    proposalId: string,
    pharmacyTenantId: string,
    input: {
      approvedByUserId: string;
      approvedAt: string;
      resultingSupplierOrderId: string;
    },
    runner: Querier = postgresService,
  ): Promise<ReorderProposal | null> {
    const { rows } = await runner.query(
      `UPDATE reorder_proposals
          SET status = 'ordered',
              approved_by_user_id = $3,
              approved_at = $4::timestamptz,
              resulting_supplier_order_id = $5
        WHERE id = $1
          AND pharmacy_tenant_id = $2
          AND status = 'pending'
       RETURNING
         id::text                         AS id,
         pharmacy_tenant_id::text         AS pharmacy_tenant_id,
         stock_item_id::text              AS stock_item_id,
         suggested_quantity,
         reason,
         status,
         approved_by_user_id::text        AS approved_by_user_id,
         approved_at,
         rejected_at,
         rejection_reason,
         resulting_supplier_order_id::text AS resulting_supplier_order_id,
         created_at`,
      [
        proposalId,
        pharmacyTenantId,
        input.approvedByUserId,
        input.approvedAt,
        input.resultingSupplierOrderId,
      ],
    );
    if (rows.length === 0) return null;
    return rowToProposal(rows[0] as Record<string, unknown>);
  }

  /**
   * pending → rejected.
   */
  async findPendingForStockItem(
    stockItemId: string,
    pharmacyTenantId: string,
    runner: Querier = postgresService,
  ): Promise<ReorderProposal | null> {
    const { rows } = await runner.query(
      `SELECT
         id::text                         AS id,
         pharmacy_tenant_id::text         AS pharmacy_tenant_id,
         stock_item_id::text              AS stock_item_id,
         suggested_quantity,
         reason,
         status,
         approved_by_user_id::text        AS approved_by_user_id,
         approved_at,
         rejected_at,
         rejection_reason,
         resulting_supplier_order_id::text AS resulting_supplier_order_id,
         created_at
       FROM reorder_proposals
       WHERE stock_item_id = $1
         AND pharmacy_tenant_id = $2
         AND status = 'pending'
       LIMIT 1`,
      [stockItemId, pharmacyTenantId],
    );
    if (rows.length === 0) return null;
    return rowToProposal(rows[0] as Record<string, unknown>);
  }

  async countPendingForPharmacy(
    pharmacyTenantId: string,
    runner: Querier = postgresService,
  ): Promise<number> {
    const { rows } = await runner.query(
      `SELECT COUNT(*)::int AS count
         FROM reorder_proposals
        WHERE pharmacy_tenant_id = $1
          AND status = 'pending'`,
      [pharmacyTenantId],
    );
    return Number((rows[0] as Record<string, unknown>).count ?? 0);
  }

  async insertPending(
    input: {
      pharmacyTenantId: string;
      stockItemId: string;
      suggestedQuantity: number;
      reason: string;
    },
    runner: Querier = postgresService,
  ): Promise<ReorderProposal> {
    const { rows } = await runner.query(
      `INSERT INTO reorder_proposals (
         pharmacy_tenant_id,
         stock_item_id,
         suggested_quantity,
         reason,
         status
       )
       VALUES ($1, $2, $3, $4, 'pending')
       RETURNING
         id::text                         AS id,
         pharmacy_tenant_id::text         AS pharmacy_tenant_id,
         stock_item_id::text              AS stock_item_id,
         suggested_quantity,
         reason,
         status,
         approved_by_user_id::text        AS approved_by_user_id,
         approved_at,
         rejected_at,
         rejection_reason,
         resulting_supplier_order_id::text AS resulting_supplier_order_id,
         created_at`,
      [
        input.pharmacyTenantId,
        input.stockItemId,
        input.suggestedQuantity,
        input.reason,
      ],
    );
    return rowToProposal(rows[0] as Record<string, unknown>);
  }

  async markRejected(
    proposalId: string,
    pharmacyTenantId: string,
    input: { rejectedAt: string; rejectionReason: string },
    runner: Querier = postgresService,
  ): Promise<ReorderProposal | null> {
    const { rows } = await runner.query(
      `UPDATE reorder_proposals
          SET status = 'rejected',
              rejected_at = $3::timestamptz,
              rejection_reason = $4
        WHERE id = $1
          AND pharmacy_tenant_id = $2
          AND status = 'pending'
       RETURNING
         id::text                         AS id,
         pharmacy_tenant_id::text         AS pharmacy_tenant_id,
         stock_item_id::text              AS stock_item_id,
         suggested_quantity,
         reason,
         status,
         approved_by_user_id::text        AS approved_by_user_id,
         approved_at,
         rejected_at,
         rejection_reason,
         resulting_supplier_order_id::text AS resulting_supplier_order_id,
         created_at`,
      [proposalId, pharmacyTenantId, input.rejectedAt, input.rejectionReason],
    );
    if (rows.length === 0) return null;
    return rowToProposal(rows[0] as Record<string, unknown>);
  }
}

function rowToProposal(row: Record<string, unknown>): ReorderProposal {
  return {
    id: String(row.id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    stockItemId: String(row.stock_item_id),
    suggestedQuantity: Number(row.suggested_quantity),
    reason: String(row.reason),
    status: String(row.status) as ReorderProposalStatus,
    approvedByUserId: row.approved_by_user_id == null
      ? null
      : String(row.approved_by_user_id),
    approvedAt: row.approved_at == null ? null : String(row.approved_at),
    rejectedAt: row.rejected_at == null ? null : String(row.rejected_at),
    rejectionReason: row.rejection_reason == null
      ? null
      : String(row.rejection_reason),
    resultingSupplierOrderId: row.resulting_supplier_order_id == null
      ? null
      : String(row.resulting_supplier_order_id),
    createdAt: String(row.created_at),
  };
}

function rowToListItem(row: Record<string, unknown>): ReorderProposalListItem {
  return {
    ...rowToProposal(row),
    medicationCode: String(row.medication_code),
    medicationCodeSystem: String(
      row.medication_code_system,
    ) as ReorderProposalListItem["medicationCodeSystem"],
    medicationName: String(row.medication_name),
  };
}

export const reorderProposalRepository = new ReorderProposalRepository();
