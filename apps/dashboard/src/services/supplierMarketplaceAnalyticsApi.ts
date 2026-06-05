import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export type SupplierAnalyticsSummary = {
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
  topProducts: Array<{
    listingId: string;
    publicTitle: string | null;
    views: number;
    saved: number;
    cartAdds: number;
    orders: number;
    revenue: number;
  }>;
  lowStockProducts: Array<{
    listingId: string;
    publicTitle: string | null;
    eventType: "stock_out" | "low_stock";
    lastSeenAt: string;
  }>;
};

export type SupplierAnalyticsTimeseries = {
  from: string;
  to: string;
  period: "day" | "week" | "month";
  points: Array<{
    periodStart: string;
    views: number;
    saved: number;
    cartAdds: number;
    orders: number;
    revenue: number;
    returns: number;
  }>;
};

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${MEDILOOP_API_BASE}${path}`, {
    headers: buildAuthHeaders(),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new PrescriptionsApiError(
      data.error ?? `Request failed (${res.status})`,
      res.status,
    );
  }
  return data;
}

export function fetchSupplierAnalyticsSummary(
  params?: { from?: string; to?: string },
): Promise<SupplierAnalyticsSummary> {
  const qs = new URLSearchParams();
  if (params?.from) qs.set("from", params.from);
  if (params?.to) qs.set("to", params.to);
  const suffix = qs.toString() ? `?${qs}` : "";
  return fetchJson(`/api/marketplace/seller/analytics/summary${suffix}`);
}

export function fetchSupplierAnalyticsTimeseries(
  params?: { from?: string; to?: string; period?: string },
): Promise<SupplierAnalyticsTimeseries> {
  const qs = new URLSearchParams();
  if (params?.from) qs.set("from", params.from);
  if (params?.to) qs.set("to", params.to);
  if (params?.period) qs.set("period", params.period);
  const suffix = qs.toString() ? `?${qs}` : "";
  return fetchJson(`/api/marketplace/seller/analytics/timeseries${suffix}`);
}
