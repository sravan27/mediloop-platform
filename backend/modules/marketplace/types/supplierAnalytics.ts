export const SUPPLIER_ANALYTICS_EVENT_TYPES = [
  "listing_viewed",
  "product_saved",
  "added_to_cart",
  "checkout_started",
  "order_paid",
  "review_submitted",
  "return_requested",
  "stock_out",
  "low_stock",
] as const;

export type SupplierAnalyticsEventType =
  typeof SUPPLIER_ANALYTICS_EVENT_TYPES[number];

export type SupplierAnalyticsPeriod = "day" | "week" | "month";

export type SupplierAnalyticsEventInput = {
  sellerTenantId: string;
  eventType: SupplierAnalyticsEventType;
  listingId?: string | null;
  productId?: string | null;
  customerProfileId?: string | null;
  orderId?: string | null;
  orderItemId?: string | null;
  amount?: number | null;
  currency?: string | null;
  metadata?: Record<string, unknown>;
};

export type SupplierAnalyticsTopProduct = {
  listingId: string;
  publicTitle: string | null;
  views: number;
  saved: number;
  cartAdds: number;
  orders: number;
  revenue: number;
};

export type SupplierAnalyticsLowStockProduct = {
  listingId: string;
  publicTitle: string | null;
  eventType: "stock_out" | "low_stock";
  lastSeenAt: string;
};

export type SupplierAnalyticsSummaryResponse = {
  from: string;
  to: string;
  totalViews: number;
  totalSaved: number;
  totalCartAdds: number;
  totalOrders: number;
  grossRevenue: number;
  currency: string;
  averageRating: number | null;
  returnRate: number | null;
  topProducts: SupplierAnalyticsTopProduct[];
  lowStockProducts: SupplierAnalyticsLowStockProduct[];
};

export type SupplierAnalyticsProductRow = {
  listingId: string;
  publicTitle: string | null;
  views: number;
  saved: number;
  cartAdds: number;
  checkoutsStarted: number;
  orders: number;
  revenue: number;
  reviews: number;
  returns: number;
  averageRating: number | null;
};

export type SupplierAnalyticsProductsResponse = {
  from: string;
  to: string;
  products: SupplierAnalyticsProductRow[];
};

export type SupplierAnalyticsTimeseriesPoint = {
  periodStart: string;
  views: number;
  saved: number;
  cartAdds: number;
  orders: number;
  revenue: number;
  returns: number;
};

export type SupplierAnalyticsTimeseriesResponse = {
  from: string;
  to: string;
  period: SupplierAnalyticsPeriod;
  points: SupplierAnalyticsTimeseriesPoint[];
};
