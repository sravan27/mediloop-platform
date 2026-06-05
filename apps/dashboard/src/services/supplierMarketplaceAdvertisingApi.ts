import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export type AdCampaignType =
  | "featured_product"
  | "featured_category"
  | "search_boost"
  | "homepage_banner";

export type AdCampaignStatus =
  | "draft"
  | "active"
  | "paused"
  | "completed"
  | "expired";

export type AdCampaign = {
  id: string;
  sellerTenantId: string;
  name: string;
  campaignType: AdCampaignType;
  status: AdCampaignStatus;
  startAt: string;
  endAt: string;
  totalBudgetAmount: number | null;
  currency: string;
  products: Array<{
    id: string;
    listingId: string;
    displayName: string;
    imageUrl: string | null;
    categoryLabel: string | null;
  }>;
  impressions?: number;
  clicks?: number;
  ctr?: number | null;
};

export type AdCampaignAnalyticsSummary = {
  activeCampaigns: number;
  totalImpressions: number;
  totalClicks: number;
  ctr: number | null;
  campaigns: Array<{
    id: string;
    name: string;
    status: AdCampaignStatus;
    impressions: number;
    clicks: number;
    ctr: number | null;
  }>;
};

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${MEDILOOP_API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...buildAuthHeaders(),
      ...(init?.headers ?? {}),
    },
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

export function fetchSupplierAdCampaigns(): Promise<{ campaigns: AdCampaign[] }> {
  return fetchJson("/api/marketplace/seller/ad-campaigns");
}

export function fetchSupplierAdCampaignAnalyticsSummary(): Promise<AdCampaignAnalyticsSummary> {
  return fetchJson("/api/marketplace/seller/ad-campaigns/analytics/summary");
}

export function createSupplierAdCampaign(body: {
  name: string;
  campaignType: AdCampaignType;
  listingIds: string[];
  startAt: string;
  endAt: string;
  status?: "draft" | "active";
}): Promise<AdCampaign> {
  return fetchJson("/api/marketplace/seller/ad-campaigns", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateSupplierAdCampaign(
  campaignId: string,
  body: Partial<{
    name: string;
    status: AdCampaignStatus;
    startAt: string;
    endAt: string;
    listingIds: string[];
  }>,
): Promise<AdCampaign> {
  return fetchJson(`/api/marketplace/seller/ad-campaigns/${campaignId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function deleteSupplierAdCampaign(campaignId: string): Promise<{ deleted: true }> {
  return fetchJson(`/api/marketplace/seller/ad-campaigns/${campaignId}`, {
    method: "DELETE",
  });
}

export const AD_CAMPAIGN_MONTHLY_FEE_EUR: Record<AdCampaignType, number> = {
  featured_product: 49,
  featured_category: 79,
  search_boost: 49,
  homepage_banner: 199,
};
