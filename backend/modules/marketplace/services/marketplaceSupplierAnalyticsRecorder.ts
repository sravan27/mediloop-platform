/**
 * PR-17 — Non-blocking supplier analytics event recording.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import type { PublicListingSnapshot } from "./marketplacePublicListingResolver.ts";
import {
  type SupplierAnalyticsEventInput,
  type SupplierAnalyticsEventType,
} from "../types/supplierAnalytics.ts";
import { marketplaceSupplierAnalyticsService } from "./marketplaceSupplierAnalyticsService.ts";

export function recordSupplierAnalyticsEvent(
  input: SupplierAnalyticsEventInput,
): void {
  marketplaceSupplierAnalyticsService().recordEvent(input).catch((err) => {
    console.error("[supplierAnalytics] failed to record event:", err);
  });
}

export function recordSupplierAnalyticsFromSnapshot(
  snapshot: PublicListingSnapshot,
  eventType: SupplierAnalyticsEventType,
  extra: Omit<
    SupplierAnalyticsEventInput,
    "sellerTenantId" | "eventType" | "listingId" | "productId"
  > = {},
): void {
  if (snapshot.sellerType !== "supplier") return;
  recordSupplierAnalyticsEvent({
    sellerTenantId: snapshot.sellerTenantId,
    listingId: snapshot.listingId,
    productId: snapshot.productId,
    eventType,
    ...extra,
  });
}

export async function recordSupplierAnalyticsForPaidOrder(
  orderId: string,
  customerProfileId: string,
): Promise<void> {
  const service = marketplaceSupplierAnalyticsService();
  const lines = await service.loadSupplierOrderLinesForOrder(orderId);
  for (const line of lines) {
    recordSupplierAnalyticsEvent({
      sellerTenantId: line.sellerTenantId,
      listingId: line.listingId,
      productId: line.productId,
      eventType: "order_paid",
      customerProfileId,
      orderId,
      orderItemId: line.orderItemId,
      amount: line.lineTotalAmount,
      currency: line.currency,
    });
  }
}

export async function isSupplierSellerTenantId(
  sellerTenantId: string,
): Promise<boolean> {
  const result = await postgresService.query(
    `SELECT lower(tenant_type) AS tenant_type
     FROM public.tenants WHERE id = $1::uuid LIMIT 1`,
    [sellerTenantId],
  );
  if (!result.rows.length) return false;
  return String((result.rows[0] as Record<string, unknown>).tenant_type) ===
    "supplier";
}

export async function recordSupplierAnalyticsCheckoutStarted(
  orderId: string,
  customerProfileId: string,
): Promise<void> {
  const service = marketplaceSupplierAnalyticsService();
  const lines = await service.loadSupplierOrderLinesForOrder(orderId);
  for (const line of lines) {
    recordSupplierAnalyticsEvent({
      sellerTenantId: line.sellerTenantId,
      listingId: line.listingId,
      productId: line.productId,
      eventType: "checkout_started",
      customerProfileId,
      orderId,
      orderItemId: line.orderItemId,
      amount: line.lineTotalAmount,
      currency: line.currency,
    });
  }
}
