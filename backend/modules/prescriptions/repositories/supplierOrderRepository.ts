import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  CreateSupplierOrderLineInput,
  MedicationCodeSystem,
  SupplierOrder,
  SupplierOrderItem,
  SupplierOrderListItem,
  SupplierOrderStatus,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

export interface SupplierOrderListFilters {
  status?: SupplierOrderStatus | null;
  limit?: number;
  offset?: number;
}

export class SupplierOrderRepository {
  async listForPharmacy(
    pharmacyTenantId: string,
    filters: SupplierOrderListFilters = {},
    runner: Querier = postgresService,
  ): Promise<SupplierOrderListItem[]> {
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);
    const offset = Math.max(filters.offset ?? 0, 0);
    const params: unknown[] = [pharmacyTenantId];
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
         COUNT(soi.id)::int             AS line_count
       FROM supplier_orders so
       LEFT JOIN supplier_order_items soi ON soi.supplier_order_id = so.id
       WHERE so.pharmacy_tenant_id = $1
         ${statusClause}
       GROUP BY so.id
       ORDER BY so.created_at DESC
       LIMIT $${params.length - 1}
       OFFSET $${params.length}`,
      params,
    );
    return (rows as Record<string, unknown>[]).map(rowToListItem);
  }

  async findByIdForPharmacy(
    orderId: string,
    pharmacyTenantId: string,
    runner: Querier = postgresService,
  ): Promise<SupplierOrder | null> {
    const { rows } = await runner.query(
      `SELECT
         id::text                    AS id,
         pharmacy_tenant_id::text    AS pharmacy_tenant_id,
         supplier_id::text           AS supplier_id,
         status,
         expected_delivery_date,
         created_by_user_id::text    AS created_by_user_id,
         notes,
         created_at,
         updated_at,
         submitted_at,
         acknowledged_at,
         shipped_at,
         shipment_carrier,
         shipment_tracking_number,
         received_at,
         cancelled_at
       FROM supplier_orders
       WHERE id = $1
         AND pharmacy_tenant_id = $2`,
      [orderId, pharmacyTenantId],
    );
    if (rows.length === 0) return null;
    return rowToOrder(rows[0] as Record<string, unknown>);
  }

  /**
   * Operational audit trail for supplier order detail (read-only).
   */
  async listAuditEventsForOrder(
    orderId: string,
    pharmacyTenantId: string,
    runner: Querier = postgresService,
  ): Promise<
    Array<{ purpose: string; actorUserId: string; createdAt: string }>
  > {
    const { rows } = await runner.query(
      `SELECT purpose, actor_user_id::text AS actor_user_id, created_at
         FROM clinical_audit_logs
        WHERE resource_type = 'SupplierOrder'
          AND resource_id = $1
          AND actor_tenant_id = $2
          AND purpose IN (
            'pharmacy.supplier_order_created',
            'pharmacy.supplier_order_submitted',
            'pharmacy.supplier_order_received'
          )
        ORDER BY created_at ASC`,
      [orderId, pharmacyTenantId],
    );
    return (rows as Record<string, unknown>[]).map((row) => ({
      purpose: String(row.purpose),
      actorUserId: String(row.actor_user_id),
      createdAt: String(row.created_at),
    }));
  }

  async listItemsForOrder(
    supplierOrderId: string,
    runner: Querier = postgresService,
  ): Promise<SupplierOrderItem[]> {
    const { rows } = await runner.query(
      `SELECT
         soi.id::text                    AS id,
         soi.supplier_order_id::text     AS supplier_order_id,
         soi.medication_code,
         soi.medication_code_system,
         soi.medication_name,
         soi.quantity_ordered,
         soi.quantity_received,
         soi.unit_cost,
         soi.expected_delivery_date,
         soi.b2b_supplier_product_id::text AS b2b_supplier_product_id,
         soi.created_at,
         p.supplier_sku,
         p.pack_size,
         p.currency,
         p.regulatory_type
       FROM supplier_order_items soi
       LEFT JOIN b2b_supplier_products p
         ON p.id = soi.b2b_supplier_product_id
       WHERE soi.supplier_order_id = $1
       ORDER BY soi.created_at ASC`,
      [supplierOrderId],
    );
    return (rows as Record<string, unknown>[]).map(rowToItem);
  }

  async createDraft(
    input: {
      pharmacyTenantId: string;
      createdByUserId: string;
      supplierId?: string | null;
      notes?: string | null;
      expectedDeliveryDate?: string | null;
      items: CreateSupplierOrderLineInput[];
    },
    runner: Querier = postgresService,
  ): Promise<{ order: SupplierOrder; items: SupplierOrderItem[] }> {
    const { rows: orderRows } = await runner.query(
      `INSERT INTO supplier_orders (
         pharmacy_tenant_id,
         supplier_id,
         status,
         expected_delivery_date,
         created_by_user_id,
         notes
       )
       VALUES ($1, $2, 'draft', $3::date, $4, $5)
       RETURNING ${ORDER_RETURNING}`,
      [
        input.pharmacyTenantId,
        input.supplierId ?? null,
        input.expectedDeliveryDate ?? null,
        input.createdByUserId,
        input.notes ?? null,
      ],
    );
    const order = rowToOrder(orderRows[0] as Record<string, unknown>);
    const items: SupplierOrderItem[] = [];

    for (const line of input.items) {
      const { rows: itemRows } = await runner.query(
        `INSERT INTO supplier_order_items (
           supplier_order_id,
           b2b_supplier_product_id,
           medication_code,
           medication_code_system,
           medication_name,
           quantity_ordered,
           unit_cost,
           expected_delivery_date
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date)
         RETURNING
           id::text                    AS id,
           supplier_order_id::text     AS supplier_order_id,
           medication_code,
           medication_code_system,
           medication_name,
           quantity_ordered,
           quantity_received,
           unit_cost,
           expected_delivery_date,
           b2b_supplier_product_id::text AS b2b_supplier_product_id,
           created_at`,
        [
          order.id,
          line.b2bSupplierProductId ?? null,
          line.medicationCode,
          line.medicationCodeSystem,
          line.medicationName,
          line.quantityOrdered,
          line.unitCost ?? null,
          line.expectedDeliveryDate ?? null,
        ],
      );
      const insertedId = String(
        (itemRows[0] as Record<string, unknown>).id,
      );
      const enriched = await this.listItemsForOrder(order.id, runner);
      const item = enriched.find((i) => i.id === insertedId);
      items.push(item ?? rowToItem(itemRows[0] as Record<string, unknown>));
    }

    return { order, items };
  }

  async markSubmitted(
    orderId: string,
    pharmacyTenantId: string,
    submittedAt: string,
    runner: Querier = postgresService,
  ): Promise<SupplierOrder | null> {
    const { rows } = await runner.query(
      `UPDATE supplier_orders
          SET status = 'submitted',
              submitted_at = $3::timestamptz
        WHERE id = $1
          AND pharmacy_tenant_id = $2
          AND status = 'draft'
       RETURNING
         id::text                    AS id,
         pharmacy_tenant_id::text    AS pharmacy_tenant_id,
         supplier_id::text           AS supplier_id,
         status,
         expected_delivery_date,
         created_by_user_id::text    AS created_by_user_id,
         notes,
         created_at,
         updated_at,
         submitted_at,
         received_at,
         cancelled_at`,
      [orderId, pharmacyTenantId, submittedAt],
    );
    if (rows.length === 0) return null;
    return rowToOrder(rows[0] as Record<string, unknown>);
  }

  async incrementItemQuantityReceived(
    input: {
      orderItemId: string;
      supplierOrderId: string;
      quantityDelta: number;
    },
    runner: Querier = postgresService,
  ): Promise<SupplierOrderItem | null> {
    const { rows } = await runner.query(
      `UPDATE supplier_order_items
          SET quantity_received = quantity_received + $3
        WHERE id = $1
          AND supplier_order_id = $2
          AND quantity_received + $3 <= quantity_ordered
       RETURNING
         id::text                    AS id,
         supplier_order_id::text     AS supplier_order_id,
         medication_code,
         medication_code_system,
         medication_name,
         quantity_ordered,
         quantity_received,
         unit_cost,
         expected_delivery_date,
         b2b_supplier_product_id::text AS b2b_supplier_product_id,
         created_at`,
      [input.orderItemId, input.supplierOrderId, input.quantityDelta],
    );
    if (rows.length === 0) return null;
    return rowToItem(rows[0] as Record<string, unknown>);
  }

  async updateOrderReceiveStatus(
    orderId: string,
    pharmacyTenantId: string,
    input: {
      status: "partially_received" | "received";
      receivedAt: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<SupplierOrder | null> {
    const { rows } = await runner.query(
      `UPDATE supplier_orders
          SET status = $3,
              received_at = CASE
                WHEN $3 = 'received' THEN $4::timestamptz
                ELSE received_at
              END
        WHERE id = $1
          AND pharmacy_tenant_id = $2
          AND status IN ('submitted', 'acknowledged', 'shipped', 'partially_received')
       RETURNING ${ORDER_RETURNING}`,
      [orderId, pharmacyTenantId, input.status, input.receivedAt],
    );
    if (rows.length === 0) return null;
    return rowToOrder(rows[0] as Record<string, unknown>);
  }

  async markCancelledByPharmacy(
    orderId: string,
    pharmacyTenantId: string,
    cancelledAt: string,
    runner: Querier = postgresService,
  ): Promise<SupplierOrder | null> {
    const { rows } = await runner.query(
      `UPDATE supplier_orders
          SET status = 'cancelled',
              cancelled_at = $3::timestamptz
        WHERE id = $1
          AND pharmacy_tenant_id = $2
          AND status IN ('draft', 'submitted')
       RETURNING ${ORDER_RETURNING}`,
      [orderId, pharmacyTenantId, cancelledAt],
    );
    if (rows.length === 0) return null;
    return rowToOrder(rows[0] as Record<string, unknown>);
  }
}

const ORDER_RETURNING = `
  id::text                    AS id,
  pharmacy_tenant_id::text    AS pharmacy_tenant_id,
  supplier_id::text           AS supplier_id,
  status,
  expected_delivery_date,
  created_by_user_id::text    AS created_by_user_id,
  notes,
  created_at,
  updated_at,
  submitted_at,
  acknowledged_at,
  shipped_at,
  shipment_carrier,
  shipment_tracking_number,
  received_at,
  delivered_at,
  cancelled_at`;

function rowToOrder(row: Record<string, unknown>): SupplierOrder {
  return {
    id: String(row.id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    supplierId: row.supplier_id == null ? null : String(row.supplier_id),
    status: String(row.status) as SupplierOrderStatus,
    expectedDeliveryDate: row.expected_delivery_date == null
      ? null
      : String(row.expected_delivery_date),
    createdByUserId: String(row.created_by_user_id),
    notes: row.notes == null ? null : String(row.notes),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    submittedAt: row.submitted_at == null ? null : String(row.submitted_at),
    acknowledgedAt: row.acknowledged_at == null
      ? null
      : String(row.acknowledged_at),
    shippedAt: row.shipped_at == null ? null : String(row.shipped_at),
    shipmentCarrier: row.shipment_carrier == null
      ? null
      : String(row.shipment_carrier),
    shipmentTrackingNumber: row.shipment_tracking_number == null
      ? null
      : String(row.shipment_tracking_number),
    receivedAt: row.received_at == null ? null : String(row.received_at),
    deliveredAt: row.delivered_at == null ? null : String(row.delivered_at),
    cancelledAt: row.cancelled_at == null ? null : String(row.cancelled_at),
  };
}

function rowToItem(row: Record<string, unknown>): SupplierOrderItem {
  return {
    id: String(row.id),
    supplierOrderId: String(row.supplier_order_id),
    medicationCode: String(row.medication_code),
    medicationCodeSystem: String(
      row.medication_code_system,
    ) as MedicationCodeSystem,
    medicationName: String(row.medication_name),
    quantityOrdered: Number(row.quantity_ordered),
    quantityReceived: Number(row.quantity_received),
    unitCost: row.unit_cost == null ? null : Number(row.unit_cost),
    expectedDeliveryDate: row.expected_delivery_date == null
      ? null
      : String(row.expected_delivery_date),
    b2bSupplierProductId: row.b2b_supplier_product_id == null
      ? null
      : String(row.b2b_supplier_product_id),
    supplierSku: row.supplier_sku == null ? null : String(row.supplier_sku),
    packSize: row.pack_size == null ? null : Number(row.pack_size),
    currency: row.currency == null ? null : String(row.currency),
    regulatoryType: row.regulatory_type == null
      ? null
      : String(row.regulatory_type),
    createdAt: String(row.created_at),
  };
}

function rowToListItem(row: Record<string, unknown>): SupplierOrderListItem {
  return {
    id: String(row.id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    supplierId: row.supplier_id == null ? null : String(row.supplier_id),
    status: String(row.status) as SupplierOrderStatus,
    expectedDeliveryDate: row.expected_delivery_date == null
      ? null
      : String(row.expected_delivery_date),
    createdByUserId: String(row.created_by_user_id),
    notes: row.notes == null ? null : String(row.notes),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    lineCount: Number(row.line_count ?? 0),
  };
}

export const supplierOrderRepository = new SupplierOrderRepository();
