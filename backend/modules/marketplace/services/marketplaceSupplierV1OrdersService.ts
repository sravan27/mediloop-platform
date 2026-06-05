/**
 * PR-18 — Read-only supplier marketplace orders API (no clinical/prescription data).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import type { MarketplaceSupplierApiPrincipal } from "../routes/resolveMarketplaceSupplierApiPrincipal.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type SupplierOrderLine = {
  id: string;
  listingId: string;
  displayName: string;
  supplierSku: string | null;
  quantity: number;
  unitPriceAmount: number;
  lineTotalAmount: number;
  currency: string;
};

export type SupplierOrderSummary = {
  id: string;
  status: string;
  paymentStatus: string;
  currency: string;
  sellerSubtotalAmount: number;
  createdAt: string;
  paidAt: string | null;
  lineCount: number;
};

export type SupplierOrderDetail = SupplierOrderSummary & {
  items: SupplierOrderLine[];
  fulfilments: Array<{
    id: string;
    status: string;
    createdAt: string;
    updatedAt: string;
  }>;
};

function lineDisplayName(metadata: Record<string, unknown>): string {
  const title = metadata.publicTitle;
  return typeof title === "string" && title.trim() ? title : "Marketplace item";
}

function lineSupplierSku(metadata: Record<string, unknown>): string | null {
  const sku = metadata.supplierSku ?? metadata.supplier_sku;
  return typeof sku === "string" && sku.trim() ? sku.trim() : null;
}

export class MarketplaceSupplierV1OrdersService {
  async listOrders(
    principal: MarketplaceSupplierApiPrincipal,
    query: { limit?: number | string | null; offset?: number | string | null },
  ): Promise<{ items: SupplierOrderSummary[] }> {
    const limit = Math.min(Math.max(Number(query.limit ?? 50) || 50, 1), 100);
    const offset = Math.max(Number(query.offset ?? 0) || 0, 0);

    const { rows } = await postgresService.query(
      `SELECT o.id::text, o.status, o.payment_status, o.currency,
              o.created_at::text, o.paid_at::text,
              COALESCE(SUM(oi.line_total_amount), 0)::int AS seller_subtotal,
              COUNT(oi.id)::int AS line_count
       FROM marketplace.orders o
       JOIN marketplace.order_items oi ON oi.order_id = o.id
       WHERE oi.seller_tenant_id = $1::uuid
         AND o.status IN ('paid', 'awaiting_payment')
       GROUP BY o.id
       ORDER BY o.created_at DESC
       LIMIT $2 OFFSET $3`,
      [principal.sellerTenantId, limit, offset],
    );

    const items = rows.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        id: String(r.id),
        status: String(r.status),
        paymentStatus: String(r.payment_status),
        currency: String(r.currency ?? "EUR"),
        sellerSubtotalAmount: Number(r.seller_subtotal),
        createdAt: String(r.created_at),
        paidAt: r.paid_at == null ? null : String(r.paid_at),
        lineCount: Number(r.line_count),
      };
    });
    return { items };
  }

  async getOrder(
    principal: MarketplaceSupplierApiPrincipal,
    orderIdRaw: string,
  ): Promise<SupplierOrderDetail> {
    const orderId = orderIdRaw.trim();
    if (!UUID_RE.test(orderId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_order_id",
        "order id must be a UUID.",
      );
    }

    const orderResult = await postgresService.query(
      `SELECT o.id::text, o.status, o.payment_status, o.currency,
              o.created_at::text, o.paid_at::text,
              COALESCE(SUM(oi.line_total_amount), 0)::int AS seller_subtotal,
              COUNT(oi.id)::int AS line_count
       FROM marketplace.orders o
       JOIN marketplace.order_items oi ON oi.order_id = o.id
       WHERE o.id = $1::uuid AND oi.seller_tenant_id = $2::uuid
       GROUP BY o.id`,
      [orderId, principal.sellerTenantId],
    );
    if (!orderResult.rows.length) {
      throw PrescriptionServiceError.notFound(
        "order_not_found",
        "Order does not exist for this supplier.",
      );
    }
    const orderRow = orderResult.rows[0] as Record<string, unknown>;

    const itemsResult = await postgresService.query(
      `SELECT oi.id::text, oi.listing_id::text, oi.quantity,
              oi.unit_price_amount, oi.line_total_amount, oi.currency, oi.metadata
       FROM marketplace.order_items oi
       WHERE oi.order_id = $1::uuid AND oi.seller_tenant_id = $2::uuid
       ORDER BY oi.created_at ASC`,
      [orderId, principal.sellerTenantId],
    );

    const items: SupplierOrderLine[] = itemsResult.rows.map((row) => {
      const r = row as Record<string, unknown>;
      const meta = (r.metadata ?? {}) as Record<string, unknown>;
      return {
        id: String(r.id),
        listingId: String(r.listing_id),
        displayName: lineDisplayName(meta),
        supplierSku: lineSupplierSku(meta),
        quantity: Number(r.quantity),
        unitPriceAmount: Number(r.unit_price_amount),
        lineTotalAmount: Number(r.line_total_amount),
        currency: String(r.currency ?? "EUR"),
      };
    });

    const fulfilmentResult = await postgresService.query(
      `SELECT id::text, status, created_at::text, updated_at::text
       FROM marketplace.seller_fulfilments
       WHERE order_id = $1::uuid AND seller_tenant_id = $2::uuid`,
      [orderId, principal.sellerTenantId],
    );

    return {
      id: String(orderRow.id),
      status: String(orderRow.status),
      paymentStatus: String(orderRow.payment_status),
      currency: String(orderRow.currency ?? "EUR"),
      sellerSubtotalAmount: Number(orderRow.seller_subtotal),
      createdAt: String(orderRow.created_at),
      paidAt: orderRow.paid_at == null ? null : String(orderRow.paid_at),
      lineCount: Number(orderRow.line_count),
      items,
      fulfilments: fulfilmentResult.rows.map((row) => {
        const r = row as Record<string, unknown>;
        return {
          id: String(r.id),
          status: String(r.status),
          createdAt: String(r.created_at),
          updatedAt: String(r.updated_at),
        };
      }),
    };
  }
}

export const marketplaceSupplierV1OrdersService =
  new MarketplaceSupplierV1OrdersService();
