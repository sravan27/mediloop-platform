/**
 * PR-17 — Supplier marketplace analytics (event store + aggregated reads).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { isSupplierMembershipRole } from "../../supplier/authorization/supplierCapabilities.ts";
import type { MarketplaceSellerActor } from "../types/sellerFulfilment.ts";
import {
  type SupplierAnalyticsEventInput,
  type SupplierAnalyticsPeriod,
  type SupplierAnalyticsProductsResponse,
  type SupplierAnalyticsSummaryResponse,
  type SupplierAnalyticsTimeseriesResponse,
  type SupplierAnalyticsTopProduct,
} from "../types/supplierAnalytics.ts";

const DEFAULT_RANGE_DAYS = 30;

export class MarketplaceSupplierAnalyticsError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "MarketplaceSupplierAnalyticsError";
  }
}

export type SupplierOrderLineSnapshot = {
  orderItemId: string;
  listingId: string;
  productId: string | null;
  sellerTenantId: string;
  lineTotalAmount: number;
  currency: string;
};

function parseDateParam(raw: string | null | undefined, field: string): Date | null {
  if (raw == null || raw === "") return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    throw new MarketplaceSupplierAnalyticsError(
      `${field} must be a valid ISO date.`,
      "invalid_date",
    );
  }
  return d;
}

function resolveRange(opts: {
  from?: string | null;
  to?: string | null;
}): { from: Date; to: Date } {
  const to = parseDateParam(opts.to, "to") ?? new Date();
  const from = parseDateParam(opts.from, "from") ??
    new Date(to.getTime() - DEFAULT_RANGE_DAYS * 24 * 60 * 60 * 1000);
  if (from > to) {
    throw new MarketplaceSupplierAnalyticsError(
      "`from` must be before `to`.",
      "invalid_range",
    );
  }
  return { from, to };
}

function parsePeriod(raw: string | null | undefined): SupplierAnalyticsPeriod {
  const p = String(raw ?? "day").toLowerCase();
  if (p === "day" || p === "week" || p === "month") return p;
  throw new MarketplaceSupplierAnalyticsError(
    "period must be day, week, or month.",
    "invalid_period",
  );
}

function assertSupplierActor(actor: MarketplaceSellerActor): void {
  if (actor.tenantType !== "supplier") {
    throw new MarketplaceSupplierAnalyticsError(
      "Supplier workspace required for marketplace analytics.",
      "SUPPLIER_WORKSPACE_REQUIRED",
    );
  }
  if (!isSupplierMembershipRole(actor.role)) {
    throw new MarketplaceSupplierAnalyticsError(
      "Insufficient supplier role for analytics.",
      "FORBIDDEN",
    );
  }
}

async function listingTitlesById(
  sellerTenantId: string,
  listingIds: string[],
): Promise<Map<string, string | null>> {
  const map = new Map<string, string | null>();
  if (!listingIds.length) return map;

  const result = await postgresService.query(
    `SELECT id::text AS listing_id, title
     FROM supplier_marketplace_listings
     WHERE supplier_tenant_id = $1::uuid AND id = ANY($2::uuid[])`,
    [sellerTenantId, listingIds],
  );
  for (const row of result.rows) {
    const r = row as Record<string, unknown>;
    map.set(String(r.listing_id), r.title == null ? null : String(r.title));
  }
  return map;
}

export class MarketplaceSupplierAnalyticsService {
  async recordEvent(input: SupplierAnalyticsEventInput): Promise<void> {
    await postgresService.query(
      `INSERT INTO marketplace.supplier_analytics_events (
         seller_tenant_id, listing_id, product_id, event_type,
         customer_profile_id, order_id, order_item_id,
         amount, currency, metadata
       ) VALUES (
         $1::uuid, $2::uuid, $3::uuid, $4,
         $5::uuid, $6::uuid, $7::uuid,
         $8, $9, $10::jsonb
       )`,
      [
        input.sellerTenantId,
        input.listingId ?? null,
        input.productId ?? null,
        input.eventType,
        input.customerProfileId ?? null,
        input.orderId ?? null,
        input.orderItemId ?? null,
        input.amount ?? null,
        input.currency ?? "EUR",
        JSON.stringify(input.metadata ?? {}),
      ],
    );
  }

  async loadSupplierOrderLinesForOrder(
    orderId: string,
  ): Promise<SupplierOrderLineSnapshot[]> {
    const result = await postgresService.query(
      `SELECT oi.id::text AS order_item_id,
              oi.listing_id::text,
              oi.product_id::text,
              oi.seller_tenant_id::text,
              oi.line_total_amount,
              oi.currency
       FROM marketplace.order_items oi
       JOIN public.tenants t ON t.id = oi.seller_tenant_id
       WHERE oi.order_id = $1::uuid
         AND lower(t.tenant_type) = 'supplier'`,
      [orderId],
    );
    return result.rows.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        orderItemId: String(r.order_item_id),
        listingId: String(r.listing_id),
        productId: r.product_id == null ? null : String(r.product_id),
        sellerTenantId: String(r.seller_tenant_id),
        lineTotalAmount: Number(r.line_total_amount),
        currency: String(r.currency ?? "EUR"),
      };
    });
  }

  async getSummary(
    actor: MarketplaceSellerActor,
    opts: { from?: string | null; to?: string | null },
  ): Promise<SupplierAnalyticsSummaryResponse> {
    assertSupplierActor(actor);
    const { from, to } = resolveRange(opts);
    const sellerId = actor.tenantId;

    const agg = await postgresService.query(
      `SELECT
         COUNT(*) FILTER (WHERE event_type = 'listing_viewed')::int AS views,
         COUNT(*) FILTER (WHERE event_type = 'product_saved')::int AS saved,
         COUNT(*) FILTER (WHERE event_type = 'added_to_cart')::int AS cart_adds,
         COUNT(*) FILTER (WHERE event_type = 'order_paid')::int AS orders,
         COALESCE(SUM(amount) FILTER (WHERE event_type = 'order_paid'), 0)::bigint AS revenue,
         COUNT(*) FILTER (WHERE event_type = 'return_requested')::int AS returns
       FROM marketplace.supplier_analytics_events
       WHERE seller_tenant_id = $1::uuid
         AND created_at >= $2::timestamptz
         AND created_at <= $3::timestamptz`,
      [sellerId, from.toISOString(), to.toISOString()],
    );
    const row = agg.rows[0] as Record<string, unknown>;
    const orders = Number(row.orders);
    const returns = Number(row.returns);

    const ratingResult = await postgresService.query(
      `SELECT ROUND(AVG(pr.rating)::numeric, 2) AS avg_rating
       FROM marketplace.product_reviews pr
       JOIN supplier_marketplace_listings l ON l.id = pr.listing_id
       WHERE l.supplier_tenant_id = $1::uuid
         AND pr.status = 'published'
         AND pr.created_at >= $2::timestamptz
         AND pr.created_at <= $3::timestamptz`,
      [sellerId, from.toISOString(), to.toISOString()],
    );
    const avgRaw = (ratingResult.rows[0] as Record<string, unknown> | undefined)
      ?.avg_rating;
    const averageRating = avgRaw == null ? null : Number(avgRaw);

    const topRows = await postgresService.query(
      `SELECT listing_id::text,
              COUNT(*) FILTER (WHERE event_type = 'listing_viewed')::int AS views,
              COUNT(*) FILTER (WHERE event_type = 'product_saved')::int AS saved,
              COUNT(*) FILTER (WHERE event_type = 'added_to_cart')::int AS cart_adds,
              COUNT(*) FILTER (WHERE event_type = 'order_paid')::int AS orders,
              COALESCE(SUM(amount) FILTER (WHERE event_type = 'order_paid'), 0)::bigint AS revenue
       FROM marketplace.supplier_analytics_events
       WHERE seller_tenant_id = $1::uuid
         AND listing_id IS NOT NULL
         AND created_at >= $2::timestamptz
         AND created_at <= $3::timestamptz
       GROUP BY listing_id
       ORDER BY revenue DESC, orders DESC, views DESC
       LIMIT 10`,
      [sellerId, from.toISOString(), to.toISOString()],
    );

    const topListingIds = topRows.rows.map((r) =>
      String((r as Record<string, unknown>).listing_id)
    );
    const titles = await listingTitlesById(sellerId, topListingIds);

    const topProducts: SupplierAnalyticsTopProduct[] = topRows.rows.map((r) => {
      const item = r as Record<string, unknown>;
      const listingId = String(item.listing_id);
      return {
        listingId,
        publicTitle: titles.get(listingId) ?? null,
        views: Number(item.views),
        saved: Number(item.saved),
        cartAdds: Number(item.cart_adds),
        orders: Number(item.orders),
        revenue: Number(item.revenue),
      };
    });

    const lowStockRows = await postgresService.query(
      `SELECT DISTINCT ON (listing_id)
              listing_id::text,
              event_type,
              created_at::text
       FROM marketplace.supplier_analytics_events
       WHERE seller_tenant_id = $1::uuid
         AND event_type IN ('low_stock', 'stock_out')
         AND listing_id IS NOT NULL
         AND created_at >= $2::timestamptz
         AND created_at <= $3::timestamptz
       ORDER BY listing_id, created_at DESC`,
      [sellerId, from.toISOString(), to.toISOString()],
    );
    const lowIds = lowStockRows.rows.map((r) =>
      String((r as Record<string, unknown>).listing_id)
    );
    const lowTitles = await listingTitlesById(sellerId, lowIds);

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      totalViews: Number(row.views),
      totalSaved: Number(row.saved),
      totalCartAdds: Number(row.cart_adds),
      totalOrders: orders,
      grossRevenue: Number(row.revenue),
      currency: "EUR",
      averageRating,
      returnRate: orders > 0 ? Math.round((returns / orders) * 10000) / 10000 : null,
      topProducts,
      lowStockProducts: lowStockRows.rows.map((r) => {
        const item = r as Record<string, unknown>;
        const listingId = String(item.listing_id);
        const eventType = String(item.event_type);
        return {
          listingId,
          publicTitle: lowTitles.get(listingId) ?? null,
          eventType: eventType === "stock_out" ? "stock_out" as const : "low_stock" as const,
          lastSeenAt: String(item.created_at),
        };
      }),
    };
  }

  async getProducts(
    actor: MarketplaceSellerActor,
    opts: { from?: string | null; to?: string | null },
  ): Promise<SupplierAnalyticsProductsResponse> {
    assertSupplierActor(actor);
    const { from, to } = resolveRange(opts);
    const sellerId = actor.tenantId;

    const rows = await postgresService.query(
      `SELECT listing_id::text,
              COUNT(*) FILTER (WHERE event_type = 'listing_viewed')::int AS views,
              COUNT(*) FILTER (WHERE event_type = 'product_saved')::int AS saved,
              COUNT(*) FILTER (WHERE event_type = 'added_to_cart')::int AS cart_adds,
              COUNT(*) FILTER (WHERE event_type = 'checkout_started')::int AS checkouts,
              COUNT(*) FILTER (WHERE event_type = 'order_paid')::int AS orders,
              COALESCE(SUM(amount) FILTER (WHERE event_type = 'order_paid'), 0)::bigint AS revenue,
              COUNT(*) FILTER (WHERE event_type = 'review_submitted')::int AS reviews,
              COUNT(*) FILTER (WHERE event_type = 'return_requested')::int AS returns
       FROM marketplace.supplier_analytics_events
       WHERE seller_tenant_id = $1::uuid
         AND listing_id IS NOT NULL
         AND created_at >= $2::timestamptz
         AND created_at <= $3::timestamptz
       GROUP BY listing_id
       ORDER BY revenue DESC, orders DESC, views DESC`,
      [sellerId, from.toISOString(), to.toISOString()],
    );

    const listingIds = rows.rows.map((r) =>
      String((r as Record<string, unknown>).listing_id)
    );
    const titles = await listingTitlesById(sellerId, listingIds);

    const ratingByListing = new Map<string, number | null>();
    if (listingIds.length) {
      const ratings = await postgresService.query(
        `SELECT listing_id::text, ROUND(AVG(rating)::numeric, 2) AS avg_rating
         FROM marketplace.product_reviews
         WHERE seller_tenant_id = $1::uuid
           AND listing_id = ANY($2::uuid[])
           AND status = 'published'
           AND created_at >= $3::timestamptz
           AND created_at <= $4::timestamptz
         GROUP BY listing_id`,
        [sellerId, listingIds, from.toISOString(), to.toISOString()],
      );
      for (const row of ratings.rows) {
        const r = row as Record<string, unknown>;
        ratingByListing.set(
          String(r.listing_id),
          r.avg_rating == null ? null : Number(r.avg_rating),
        );
      }
    }

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      products: rows.rows.map((r) => {
        const item = r as Record<string, unknown>;
        const listingId = String(item.listing_id);
        return {
          listingId,
          publicTitle: titles.get(listingId) ?? null,
          views: Number(item.views),
          saved: Number(item.saved),
          cartAdds: Number(item.cart_adds),
          checkoutsStarted: Number(item.checkouts),
          orders: Number(item.orders),
          revenue: Number(item.revenue),
          reviews: Number(item.reviews),
          returns: Number(item.returns),
          averageRating: ratingByListing.get(listingId) ?? null,
        };
      }),
    };
  }

  async getTimeseries(
    actor: MarketplaceSellerActor,
    opts: {
      from?: string | null;
      to?: string | null;
      period?: string | null;
    },
  ): Promise<SupplierAnalyticsTimeseriesResponse> {
    assertSupplierActor(actor);
    const { from, to } = resolveRange(opts);
    const period = parsePeriod(opts.period);
    const sellerId = actor.tenantId;
    const trunc = period === "day" ? "day" : period === "week" ? "week" : "month";

    const rows = await postgresService.query(
      `SELECT date_trunc('${trunc}', created_at AT TIME ZONE 'UTC')::timestamptz AS period_start,
              COUNT(*) FILTER (WHERE event_type = 'listing_viewed')::int AS views,
              COUNT(*) FILTER (WHERE event_type = 'product_saved')::int AS saved,
              COUNT(*) FILTER (WHERE event_type = 'added_to_cart')::int AS cart_adds,
              COUNT(*) FILTER (WHERE event_type = 'order_paid')::int AS orders,
              COALESCE(SUM(amount) FILTER (WHERE event_type = 'order_paid'), 0)::bigint AS revenue,
              COUNT(*) FILTER (WHERE event_type = 'return_requested')::int AS returns
       FROM marketplace.supplier_analytics_events
       WHERE seller_tenant_id = $1::uuid
         AND created_at >= $2::timestamptz
         AND created_at <= $3::timestamptz
       GROUP BY 1
       ORDER BY 1 ASC`,
      [sellerId, from.toISOString(), to.toISOString()],
    );

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      period,
      points: rows.rows.map((r) => {
        const item = r as Record<string, unknown>;
        return {
          periodStart: String(item.period_start),
          views: Number(item.views),
          saved: Number(item.saved),
          cartAdds: Number(item.cart_adds),
          orders: Number(item.orders),
          revenue: Number(item.revenue),
          returns: Number(item.returns),
        };
      }),
    };
  }
}

let cached: MarketplaceSupplierAnalyticsService | null = null;

export function marketplaceSupplierAnalyticsService(): MarketplaceSupplierAnalyticsService {
  if (!cached) cached = new MarketplaceSupplierAnalyticsService();
  return cached;
}

export function _resetMarketplaceSupplierAnalyticsServiceForTests(): void {
  cached = null;
}
