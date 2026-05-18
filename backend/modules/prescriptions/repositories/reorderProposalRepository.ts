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
         rp.b2b_supplier_product_id::text AS b2b_supplier_product_id,
         rp.created_at,
         psi.medication_code,
         psi.medication_code_system,
         psi.medication_name,
         p.id::text                         AS link_product_id,
         p.supplier_tenant_id::text         AS link_supplier_tenant_id,
         st.legal_name                      AS link_supplier_legal_name,
         st.trading_name                    AS link_supplier_trading_name,
         p.supplier_sku                     AS link_supplier_sku,
         p.display_name                     AS link_display_name,
         p.unit_price::text                 AS link_unit_price,
         p.currency                         AS link_currency,
         p.pack_size                        AS link_pack_size,
         p.regulatory_type                  AS link_regulatory_type
       FROM reorder_proposals rp
       JOIN pharmacy_stock_items psi
         ON psi.id = rp.stock_item_id
        AND psi.pharmacy_tenant_id = rp.pharmacy_tenant_id
       LEFT JOIN b2b_supplier_products p
         ON p.id = rp.b2b_supplier_product_id
       LEFT JOIN supplier_tenants st
         ON st.tenant_id = p.supplier_tenant_id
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
         rp.b2b_supplier_product_id::text AS b2b_supplier_product_id,
         rp.created_at,
         psi.medication_code,
         psi.medication_code_system,
         psi.medication_name,
         p.id::text                         AS link_product_id,
         p.supplier_tenant_id::text         AS link_supplier_tenant_id,
         st.legal_name                      AS link_supplier_legal_name,
         st.trading_name                    AS link_supplier_trading_name,
         p.supplier_sku                     AS link_supplier_sku,
         p.display_name                     AS link_display_name,
         p.unit_price::text                 AS link_unit_price,
         p.currency                         AS link_currency,
         p.pack_size                        AS link_pack_size,
         p.regulatory_type                  AS link_regulatory_type
       FROM reorder_proposals rp
       JOIN pharmacy_stock_items psi
         ON psi.id = rp.stock_item_id
        AND psi.pharmacy_tenant_id = rp.pharmacy_tenant_id
       LEFT JOIN b2b_supplier_products p
         ON p.id = rp.b2b_supplier_product_id
       LEFT JOIN supplier_tenants st
         ON st.tenant_id = p.supplier_tenant_id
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
         b2b_supplier_product_id::text AS b2b_supplier_product_id,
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
         b2b_supplier_product_id::text AS b2b_supplier_product_id,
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
      b2bSupplierProductId?: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<ReorderProposal> {
    const { rows } = await runner.query(
      `INSERT INTO reorder_proposals (
         pharmacy_tenant_id,
         stock_item_id,
         suggested_quantity,
         reason,
         b2b_supplier_product_id,
         status
       )
       VALUES ($1, $2, $3, $4, $5, 'pending')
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
         b2b_supplier_product_id::text AS b2b_supplier_product_id,
         created_at`,
      [
        input.pharmacyTenantId,
        input.stockItemId,
        input.suggestedQuantity,
        input.reason,
        input.b2bSupplierProductId ?? null,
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
         b2b_supplier_product_id::text AS b2b_supplier_product_id,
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
    b2bSupplierProductId: row.b2b_supplier_product_id == null
      ? null
      : String(row.b2b_supplier_product_id),
    createdAt: String(row.created_at),
  };
}

function rowToListItem(row: Record<string, unknown>): ReorderProposalListItem {
  const linked = row.link_product_id != null
    ? {
      productId: String(row.link_product_id),
      supplierTenantId: String(row.link_supplier_tenant_id),
      supplierLegalName: String(row.link_supplier_legal_name),
      supplierTradingName: row.link_supplier_trading_name == null
        ? null
        : String(row.link_supplier_trading_name),
      supplierSku: String(row.link_supplier_sku),
      displayName: String(row.link_display_name),
      unitPrice: String(row.link_unit_price),
      currency: String(row.link_currency),
      packSize: Number(row.link_pack_size),
      regulatoryType: String(row.link_regulatory_type),
    }
    : null;

  return {
    ...rowToProposal(row),
    medicationCode: String(row.medication_code),
    medicationCodeSystem: String(
      row.medication_code_system,
    ) as ReorderProposalListItem["medicationCodeSystem"],
    medicationName: String(row.medication_name),
    linkedCatalogProduct: linked,
  };
}

export const reorderProposalRepository = new ReorderProposalRepository();
