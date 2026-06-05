/**
 * PR-10 — Idempotent seller fulfilment creation when a marketplace order is paid.
 *
 * Called synchronously inside the paid webhook transaction (same pattern as
 * pharmacy stock finalization in paymentWebhookService).
 *
 * Stock decrement is intentionally deferred — see PR-10 scope notes.
 */

import type { QueryRunner } from "../../../shared/services/transaction.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { emitSupplierFulfilmentWebhook } from "./marketplaceSupplierWebhookEventBridge.ts";

type OrderItemForFulfilment = {
  id: string;
  seller_tenant_id: string;
  quantity: number;
};

async function loadOrderItemsForFulfilment(
  orderId: string,
  runner: Pick<QueryRunner, "query">,
): Promise<OrderItemForFulfilment[]> {
  const result = await runner.query(
    `SELECT id::text, seller_tenant_id::text, quantity
     FROM marketplace.order_items
     WHERE order_id = $1::uuid
     ORDER BY created_at ASC`,
    [orderId],
  );
  return result.rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: String(r.id),
      seller_tenant_id: String(r.seller_tenant_id),
      quantity: Number(r.quantity),
    };
  });
}

function groupItemsBySeller(
  items: OrderItemForFulfilment[],
): Map<string, OrderItemForFulfilment[]> {
  const groups = new Map<string, OrderItemForFulfilment[]>();
  for (const item of items) {
    const list = groups.get(item.seller_tenant_id) ?? [];
    list.push(item);
    groups.set(item.seller_tenant_id, list);
  }
  return groups;
}

/**
 * Create one fulfilment per seller tenant for the order.
 * Idempotent via UNIQUE(order_id, seller_tenant_id) and
 * UNIQUE(seller_fulfilment_id, order_item_id).
 */
export async function ensureSellerFulfilmentsForPaidOrder(
  orderId: string,
  runner: Pick<QueryRunner, "query"> = postgresService,
): Promise<{ createdCount: number }> {
  const items = await loadOrderItemsForFulfilment(orderId, runner);
  if (!items.length) {
    return { createdCount: 0 };
  }

  let createdCount = 0;
  const groups = groupItemsBySeller(items);

  for (const [sellerTenantId, sellerItems] of groups) {
    const insert = await runner.query(
      `INSERT INTO marketplace.seller_fulfilments (
         order_id, seller_tenant_id, status
       ) VALUES ($1::uuid, $2::uuid, 'pending')
       ON CONFLICT (order_id, seller_tenant_id) DO NOTHING
       RETURNING id::text AS id`,
      [orderId, sellerTenantId],
    );

    let fulfilmentId: string;
    if (insert.rows.length) {
      fulfilmentId = String((insert.rows[0] as Record<string, unknown>).id);
      createdCount += 1;
      emitSupplierFulfilmentWebhook("marketplace.fulfilment.created", {
        fulfilmentId,
        orderId,
        sellerTenantId,
        status: "pending",
      });
    } else {
      const existing = await runner.query(
        `SELECT id::text AS id
         FROM marketplace.seller_fulfilments
         WHERE order_id = $1::uuid AND seller_tenant_id = $2::uuid
         LIMIT 1`,
        [orderId, sellerTenantId],
      );
      if (!existing.rows.length) continue;
      fulfilmentId = String((existing.rows[0] as Record<string, unknown>).id);
    }

    for (const line of sellerItems) {
      await runner.query(
        `INSERT INTO marketplace.seller_fulfilment_items (
           seller_fulfilment_id, order_item_id, quantity, status
         ) VALUES ($1::uuid, $2::uuid, $3, 'pending')
         ON CONFLICT (seller_fulfilment_id, order_item_id) DO NOTHING`,
        [fulfilmentId, line.id, line.quantity],
      );
    }
  }

  return { createdCount };
}
