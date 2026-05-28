import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type { SupplierOrder } from "../../prescriptions/types/pharmacy.ts";
import type { SupplierOrderStatus } from "../../prescriptions/types/statuses.ts";

type Querier = Pick<QueryRunner, "query">;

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
    cancelledAt: row.cancelled_at != null ? String(row.cancelled_at) : null,
    deliveredAt: row.delivered_at != null ? String(row.delivered_at) : null,
  };
}

export class SupplierOrderWriteRepository {
  async markAcknowledged(
    orderId: string,
    supplierTenantId: string,
    acknowledgedAt: string,
    runner: Querier = postgresService,
  ): Promise<SupplierOrder | null> {
    const { rows } = await runner.query(
      `UPDATE supplier_orders
          SET status = 'acknowledged',
              acknowledged_at = $3::timestamptz
        WHERE id = $1
          AND supplier_id = $2
          AND status = 'submitted'
       RETURNING ${ORDER_RETURNING}`,
      [orderId, supplierTenantId, acknowledgedAt],
    );
    if (rows.length === 0) return null;
    return rowToOrder(rows[0] as Record<string, unknown>);
  }

  async markShipped(
    orderId: string,
    supplierTenantId: string,
    input: {
      shippedAt: string;
      carrier: string | null;
      trackingNumber: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<SupplierOrder | null> {
    const { rows } = await runner.query(
      `UPDATE supplier_orders
          SET status = 'shipped',
              shipped_at = $3::timestamptz,
              shipment_carrier = $4,
              shipment_tracking_number = $5
        WHERE id = $1
          AND supplier_id = $2
          AND status = 'acknowledged'
       RETURNING ${ORDER_RETURNING}`,
      [
        orderId,
        supplierTenantId,
        input.shippedAt,
        input.carrier,
        input.trackingNumber,
      ],
    );
    if (rows.length === 0) return null;
    return rowToOrder(rows[0] as Record<string, unknown>);
  }

  async markCancelledBySupplier(
    orderId: string,
    supplierTenantId: string,
    cancelledAt: string,
    runner: Querier = postgresService,
  ): Promise<SupplierOrder | null> {
    const { rows } = await runner.query(
      `UPDATE supplier_orders
          SET status = 'cancelled',
              cancelled_at = $3::timestamptz
        WHERE id = $1
          AND supplier_id = $2
          AND status IN ('submitted', 'acknowledged')
          AND NOT EXISTS (
            SELECT 1
              FROM supplier_order_items soi
             WHERE soi.supplier_order_id = supplier_orders.id
               AND soi.quantity_received > 0
          )
       RETURNING ${ORDER_RETURNING}`,
      [orderId, supplierTenantId, cancelledAt],
    );
    if (rows.length === 0) return null;
    return rowToOrder(rows[0] as Record<string, unknown>);
  }

  async markDelivered(
    orderId: string,
    supplierTenantId: string,
    deliveredAt: string,
    runner: Querier = postgresService,
  ): Promise<SupplierOrder | null> {
    const { rows } = await runner.query(
      `UPDATE supplier_orders
          SET delivered_at = $3::timestamptz
        WHERE id = $1
          AND supplier_id = $2
          AND status = 'shipped'
          AND delivered_at IS NULL
       RETURNING ${ORDER_RETURNING}`,
      [orderId, supplierTenantId, deliveredAt],
    );
    if (rows.length === 0) return null;
    return rowToOrder(rows[0] as Record<string, unknown>);
  }
}

export const supplierOrderWriteRepository = new SupplierOrderWriteRepository();
