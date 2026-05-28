import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  SupplierOrder,
  SupplierOrderItem,
} from "../../prescriptions/types/pharmacy.ts";
import type { SupplierOrderStatus } from "../../prescriptions/types/statuses.ts";

type Querier = Pick<QueryRunner, "query">;

export interface SupplierOrderForSupplierRow extends SupplierOrder {
  pharmacyDisplayName: string;
  lineCount: number;
}

export interface SupplierOrderListFilters {
  status?: SupplierOrderStatus | null;
  limit?: number;
  offset?: number;
}

function rowToOrder(row: Record<string, unknown>): SupplierOrder {
  return {
    id: String(row.id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    supplierId: row.supplier_id != null ? String(row.supplier_id) : null,
    status: String(row.status) as SupplierOrderStatus,
    expectedDeliveryDate: row.expected_delivery_date != null
      ? String(row.expected_delivery_date)
      : null,
    createdByUserId: String(row.created_by_user_id),
    notes: row.notes != null ? String(row.notes) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    submittedAt: row.submitted_at != null ? String(row.submitted_at) : null,
    acknowledgedAt: row.acknowledged_at != null
      ? String(row.acknowledged_at)
      : null,
    shippedAt: row.shipped_at != null ? String(row.shipped_at) : null,
    shipmentCarrier: row.shipment_carrier != null
      ? String(row.shipment_carrier)
      : null,
    shipmentTrackingNumber: row.shipment_tracking_number != null
      ? String(row.shipment_tracking_number)
      : null,
    receivedAt: row.received_at != null ? String(row.received_at) : null,
    deliveredAt: row.delivered_at != null ? String(row.delivered_at) : null,
    cancelledAt: row.cancelled_at != null ? String(row.cancelled_at) : null,
  };
}

function rowToItem(row: Record<string, unknown>): SupplierOrderItem {
  return {
    id: String(row.id),
    supplierOrderId: String(row.supplier_order_id),
    medicationCode: String(row.medication_code),
    medicationCodeSystem: String(row.medication_code_system) as SupplierOrderItem["medicationCodeSystem"],
    medicationName: String(row.medication_name),
    quantityOrdered: Number(row.quantity_ordered),
    quantityReceived: Number(row.quantity_received),
    unitCost: row.unit_cost != null ? Number(row.unit_cost) : null,
    expectedDeliveryDate: row.expected_delivery_date != null
      ? String(row.expected_delivery_date)
      : null,
    b2bSupplierProductId: row.b2b_supplier_product_id != null
      ? String(row.b2b_supplier_product_id)
      : null,
    supplierSku: row.supplier_sku != null ? String(row.supplier_sku) : null,
    packSize: row.pack_size != null ? Number(row.pack_size) : null,
    currency: row.currency != null ? String(row.currency) : null,
    regulatoryType: row.regulatory_type != null
      ? String(row.regulatory_type)
      : null,
    createdAt: String(row.created_at),
  };
}

export class SupplierOrderReadRepository {
  /**
   * Orders visible to wholesaler: linked supplier_id, excluding pharmacy drafts.
   */
  async listForSupplier(
    supplierTenantId: string,
    filters: SupplierOrderListFilters = {},
    runner: Querier = postgresService,
  ): Promise<SupplierOrderForSupplierRow[]> {
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);
    const offset = Math.max(filters.offset ?? 0, 0);
    const params: unknown[] = [supplierTenantId];
    let statusClause = "";
    if (filters.status) {
      params.push(filters.status);
      statusClause = ` AND so.status = $${params.length}`;
    }
    params.push(limit, offset);

    const { rows } = await runner.query(
      `SELECT
         so.id::text                    AS id,
         so.pharmacy_tenant_id::text    AS pharmacy_tenant_id,
         so.supplier_id::text           AS supplier_id,
         so.status,
         so.expected_delivery_date,
         so.created_by_user_id::text    AS created_by_user_id,
         so.notes,
         so.created_at,
         so.updated_at,
         so.submitted_at,
         so.acknowledged_at,
         so.shipped_at,
         so.shipment_carrier,
         so.shipment_tracking_number,
         so.received_at,
         so.delivered_at,
         so.cancelled_at,
         t.name                         AS pharmacy_display_name,
         COUNT(soi.id)::int             AS line_count
       FROM supplier_orders so
       INNER JOIN public.tenants t ON t.id = so.pharmacy_tenant_id
       LEFT JOIN supplier_order_items soi ON soi.supplier_order_id = so.id
       WHERE so.supplier_id = $1
         AND so.status <> 'draft'
         ${statusClause}
       GROUP BY so.id, t.name
       ORDER BY so.created_at DESC
       LIMIT $${params.length - 1}
       OFFSET $${params.length}`,
      params,
    );

    return (rows as Record<string, unknown>[]).map((row) => ({
      ...rowToOrder(row),
      pharmacyDisplayName: String(row.pharmacy_display_name),
      lineCount: Number(row.line_count),
    }));
  }

  async findByIdForSupplier(
    supplierTenantId: string,
    orderId: string,
    runner: Querier = postgresService,
  ): Promise<(SupplierOrder & { pharmacyDisplayName: string }) | null> {
    const { rows } = await runner.query(
      `SELECT
         so.id::text                    AS id,
         so.pharmacy_tenant_id::text    AS pharmacy_tenant_id,
         so.supplier_id::text           AS supplier_id,
         so.status,
         so.expected_delivery_date,
         so.created_by_user_id::text    AS created_by_user_id,
         so.notes,
         so.created_at,
         so.updated_at,
         so.submitted_at,
         so.acknowledged_at,
         so.shipped_at,
         so.shipment_carrier,
         so.shipment_tracking_number,
         so.received_at,
         so.delivered_at,
         so.cancelled_at,
         t.name                         AS pharmacy_display_name
       FROM supplier_orders so
       INNER JOIN public.tenants t ON t.id = so.pharmacy_tenant_id
       WHERE so.id = $1
         AND so.supplier_id = $2
         AND so.status <> 'draft'`,
      [orderId, supplierTenantId],
    );
    if (rows.length === 0) return null;
    const row = rows[0] as Record<string, unknown>;
    return {
      ...rowToOrder(row),
      pharmacyDisplayName: String(row.pharmacy_display_name),
    };
  }

  async listItemsForOrder(
    supplierOrderId: string,
    runner: Querier = postgresService,
  ): Promise<SupplierOrderItem[]> {
    const { rows } = await runner.query(
      `SELECT
         id::text                    AS id,
         supplier_order_id::text     AS supplier_order_id,
         medication_code,
         medication_code_system,
         medication_name,
         quantity_ordered,
         quantity_received,
         unit_cost,
         expected_delivery_date,
         created_at
       FROM supplier_order_items
       WHERE supplier_order_id = $1
       ORDER BY created_at ASC`,
      [supplierOrderId],
    );
    return (rows as Record<string, unknown>[]).map(rowToItem);
  }
}

export const supplierOrderReadRepository = new SupplierOrderReadRepository();
