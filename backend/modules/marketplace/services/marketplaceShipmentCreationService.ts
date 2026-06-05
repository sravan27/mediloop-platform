/**
 * PR-11 — Idempotent shipment creation when seller fulfilment is ready.
 *
 * No carrier APIs, no delivery pricing — lifecycle + ownership only.
 */

import type { QueryRunner } from "../../../shared/services/transaction.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { normalizeDeliveryMethod } from "../types/shipment.ts";

type FulfilmentRow = {
  id: string;
  order_id: string;
  seller_tenant_id: string;
  status: string;
  ready_at: string | null;
};

async function loadFulfilment(
  fulfilmentId: string,
  runner: Pick<QueryRunner, "query">,
): Promise<FulfilmentRow | null> {
  const result = await runner.query(
    `SELECT id::text, order_id::text, seller_tenant_id::text, status,
            ready_at::text
     FROM marketplace.seller_fulfilments
     WHERE id = $1::uuid
     LIMIT 1`,
    [fulfilmentId],
  );
  if (!result.rows.length) return null;
  const row = result.rows[0] as Record<string, unknown>;
  return {
    id: String(row.id),
    order_id: String(row.order_id),
    seller_tenant_id: String(row.seller_tenant_id),
    status: String(row.status),
    ready_at: row.ready_at == null ? null : String(row.ready_at),
  };
}

/**
 * Create at most one shipment per seller fulfilment when status is ready_for_pickup.
 */
export async function ensureShipmentForReadyFulfilment(
  fulfilmentId: string,
  deliveryMethodRaw: unknown = "carrier_delivery",
  runner: Pick<QueryRunner, "query"> = postgresService,
): Promise<{ created: boolean; shipmentId: string | null }> {
  const fulfilment = await loadFulfilment(fulfilmentId, runner);
  if (!fulfilment || fulfilment.status !== "ready_for_pickup") {
    return { created: false, shipmentId: null };
  }

  const deliveryMethod = normalizeDeliveryMethod(deliveryMethodRaw);

  const insert = await runner.query(
    `INSERT INTO marketplace.shipments (
       order_id, seller_fulfilment_id, seller_tenant_id,
       status, delivery_method, ready_at
     ) VALUES (
       $1::uuid, $2::uuid, $3::uuid,
       'ready_for_dispatch', $4, COALESCE($5::timestamptz, now())
     )
     ON CONFLICT (seller_fulfilment_id) DO NOTHING
     RETURNING id::text AS id`,
    [
      fulfilment.order_id,
      fulfilment.id,
      fulfilment.seller_tenant_id,
      deliveryMethod,
      fulfilment.ready_at,
    ],
  );

  if (insert.rows.length) {
    return {
      created: true,
      shipmentId: String((insert.rows[0] as Record<string, unknown>).id),
    };
  }

  const existing = await runner.query(
    `SELECT id::text AS id FROM marketplace.shipments
     WHERE seller_fulfilment_id = $1::uuid LIMIT 1`,
    [fulfilmentId],
  );
  return {
    created: false,
    shipmentId: existing.rows.length
      ? String((existing.rows[0] as Record<string, unknown>).id)
      : null,
  };
}

/** Backfill shipments for all ready fulfilments on an order (idempotent). */
export async function ensureShipmentsForOrderReadyFulfilments(
  orderId: string,
  runner: Pick<QueryRunner, "query"> = postgresService,
): Promise<number> {
  const rows = await runner.query(
    `SELECT id::text FROM marketplace.seller_fulfilments
     WHERE order_id = $1::uuid AND status = 'ready_for_pickup'`,
    [orderId],
  );
  let created = 0;
  for (const row of rows.rows) {
    const id = String((row as Record<string, unknown>).id);
    const result = await ensureShipmentForReadyFulfilment(id, "carrier_delivery", runner);
    if (result.created) created += 1;
  }
  return created;
}
