/**
 * Pharmacy marketplace publication API — entitlement + lifecycle.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export type MarketplaceDisabledReason =
  | "subscription_missing"
  | "plan_missing_feature"
  | "subscription_inactive"
  | "limit_reached";

export interface PharmacyMarketplaceEntitlements {
  enabled: boolean;
  reason?: MarketplaceDisabledReason;
  listingLimit: number | null;
  currentPublishedListings: number;
  planName: string | null;
  planKey: string | null;
}

export type MarketplaceComplianceStatus =
  | "eligible"
  | "blocked_rx"
  | "blocked_secured"
  | "blocked_controlled"
  | "blocked_missing_data"
  | "manual_review_required";

export interface MarketplacePublishGuard {
  allowed: boolean;
  complianceStatus: MarketplaceComplianceStatus;
  reasons: string[];
}

export interface MarketplaceListing {
  id: string;
  pharmacyTenantId: string;
  stockItemId: string;
  publicTitle: string;
  publicPrice: string | null;
  categoryLabel: string | null;
  status: string;
  visibility: string;
  complianceStatus: MarketplaceComplianceStatus;
  isPubliclyVisible: boolean;
}

async function fetchJson<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, {
    ...init,
    headers: buildAuthHeaders(
      init?.method && init.method !== "GET"
        ? {
            "Content-Type": "application/json",
            ...(init.headers as Record<string, string>),
          }
        : (init?.headers as Record<string, string>),
    ),
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    const body = data as { error?: string; code?: string };
    throw new PrescriptionsApiError(
      res.status,
      body.code ?? String(res.status),
      body.error ?? res.statusText ?? "Request failed.",
    );
  }
  return data;
}

export async function fetchPharmacyMarketplaceEntitlements(): Promise<PharmacyMarketplaceEntitlements> {
  return await fetchJson<PharmacyMarketplaceEntitlements>(
    `${MEDILOOP_API_BASE}/api/pharmacy/marketplace/entitlement`,
  );
}

export async function fetchStockPublishGuard(
  stockItemId: string,
): Promise<MarketplacePublishGuard> {
  return await fetchJson<MarketplacePublishGuard>(
    `${MEDILOOP_API_BASE}/api/pharmacy/marketplace/stock/${encodeURIComponent(stockItemId)}/publish-guard`,
  );
}

export async function publishMarketplaceListing(
  listingId: string,
): Promise<{ listing: MarketplaceListing }> {
  return await fetchJson<{ listing: MarketplaceListing }>(
    `${MEDILOOP_API_BASE}/api/pharmacy/marketplace/listings/${encodeURIComponent(listingId)}/publish`,
    { method: "POST" },
  );
}

export async function unpublishMarketplaceListing(
  listingId: string,
): Promise<{ listing: MarketplaceListing }> {
  return await fetchJson<{ listing: MarketplaceListing }>(
    `${MEDILOOP_API_BASE}/api/pharmacy/marketplace/listings/${encodeURIComponent(listingId)}/unpublish`,
    { method: "POST" },
  );
}

export function complianceStatusLabel(status: MarketplaceComplianceStatus | null | undefined): string {
  switch (status) {
    case "eligible":
      return "Eligible";
    case "blocked_rx":
      return "Blocked: prescription required";
    case "blocked_secured":
      return "Blocked: secured prescription";
    case "blocked_controlled":
      return "Blocked: controlled substance";
    case "blocked_missing_data":
      return "Blocked: missing data / stock";
    case "manual_review_required":
      return "Manual review required";
    default:
      return "Unknown";
  }
}
