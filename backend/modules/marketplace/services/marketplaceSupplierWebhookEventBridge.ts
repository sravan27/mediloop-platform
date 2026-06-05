/**
 * PR-18 — Bridge marketplace domain events to supplier webhook deliveries.
 * Payloads contain commerce data only — no clinical, prescription, or payout fields.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { marketplaceSupplierWebhookEmitter } from "./marketplaceSupplierWebhookEmitter.ts";
import type { SupplierWebhookEventType } from "../types/supplierDeveloper.ts";

function fireAndForget(
  sellerTenantId: string,
  eventType: SupplierWebhookEventType,
  payload: Record<string, unknown>,
): void {
  marketplaceSupplierWebhookEmitter.enqueueForSeller(
    sellerTenantId,
    eventType,
    payload,
  ).catch((err) => {
    console.error(
      `[supplierWebhook] enqueue failed ${eventType} tenant=${sellerTenantId}:`,
      err,
    );
  });
}

export function emitSupplierOrderPaidWebhook(input: {
  orderId: string;
  currency: string;
  totalAmount: number;
  paidAt: string;
}): void {
  postgresService.query(
    `SELECT seller_tenant_id::text,
            COALESCE(SUM(line_total_amount), 0)::int AS seller_subtotal,
            COUNT(*)::int AS line_count
     FROM marketplace.order_items
     WHERE order_id = $1::uuid
     GROUP BY seller_tenant_id`,
    [input.orderId],
  ).then(({ rows }) => {
    for (const row of rows) {
      const r = row as Record<string, unknown>;
      fireAndForget(String(r.seller_tenant_id), "marketplace.order.paid", {
        orderId: input.orderId,
        currency: input.currency,
        orderTotalAmount: input.totalAmount,
        sellerSubtotalAmount: Number(r.seller_subtotal),
        lineCount: Number(r.line_count),
        paidAt: input.paidAt,
      });
    }
  }).catch((err) => {
    console.error("[supplierWebhook] order.paid fan-out failed:", err);
  });
}

export function emitSupplierFulfilmentWebhook(
  eventType:
    | "marketplace.fulfilment.created"
    | "marketplace.fulfilment.accepted"
    | "marketplace.fulfilment.ready",
  input: {
    fulfilmentId: string;
    orderId: string;
    sellerTenantId: string;
    status: string;
  },
): void {
  fireAndForget(input.sellerTenantId, eventType, {
    fulfilmentId: input.fulfilmentId,
    orderId: input.orderId,
    status: input.status,
  });
}

export function emitSupplierReturnRequestedWebhook(input: {
  returnRequestId: string;
  orderId: string;
  sellerTenantId: string;
  reason: string;
  itemCount: number;
}): void {
  fireAndForget(input.sellerTenantId, "marketplace.return.requested", {
    returnRequestId: input.returnRequestId,
    orderId: input.orderId,
    reason: input.reason,
    itemCount: input.itemCount,
  });
}

export function emitSupplierReviewSubmittedWebhook(input: {
  reviewId: string;
  orderId: string;
  orderItemId: string;
  listingId: string;
  sellerTenantId: string;
  rating: number;
}): void {
  fireAndForget(input.sellerTenantId, "marketplace.review.submitted", {
    reviewId: input.reviewId,
    orderId: input.orderId,
    orderItemId: input.orderItemId,
    listingId: input.listingId,
    rating: input.rating,
  });
}

export function emitSupplierStockWebhook(
  eventType: "marketplace.stock.low" | "marketplace.stock.out",
  input: {
    sellerTenantId: string;
    catalogItemId: string;
    supplierSku: string;
    availableQuantity: number | null;
    publicLabel: string;
  },
): void {
  fireAndForget(input.sellerTenantId, eventType, {
    catalogItemId: input.catalogItemId,
    supplierSku: input.supplierSku,
    availableQuantity: input.availableQuantity,
    publicLabel: input.publicLabel,
  });
}
