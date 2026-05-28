import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export type SupplierMarketplaceDisabledReason =
  | "supplier_not_active"
  | "subscription_missing"
  | "plan_missing_feature"
  | "subscription_inactive"
  | "limit_reached";

export interface SupplierMarketplaceEntitlements {
  enabled: boolean;
  reason?: SupplierMarketplaceDisabledReason;
  listingLimit: number | null;
  currentPublishedListings: number;
  planName: string | null;
  planKey: string | null;
}

export type SupplierMarketplaceComplianceStatus =
  | "eligible"
  | "blocked_rx"
  | "blocked_secured"
  | "blocked_controlled"
  | "blocked_restricted"
  | "blocked_missing_data"
  | "manual_review_required";

export interface SupplierMarketplacePublishGuard {
  allowed: boolean;
  complianceStatus: SupplierMarketplaceComplianceStatus;
  reasons: string[];
}

export interface SupplierMarketplaceListing {
  id: string;
  supplierTenantId: string;
  supplierCatalogItemId: string;
  title: string;
  description: string | null;
  publicPriceCents: number;
  currency: string;
  category: string;
  subcategory: string | null;
  status: string;
  visibility: string;
  complianceStatus: SupplierMarketplaceComplianceStatus;
  publishedAt: string | null;
  supplierSku?: string;
  catalogDisplayName?: string;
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

export async function fetchSupplierMarketplaceEntitlements(): Promise<SupplierMarketplaceEntitlements> {
  return await fetchJson<SupplierMarketplaceEntitlements>(
    `${MEDILOOP_API_BASE}/api/supplier/marketplace/entitlement`,
  );
}

export async function listSupplierMarketplaceListings(): Promise<{
  items: SupplierMarketplaceListing[];
}> {
  return await fetchJson<{ items: SupplierMarketplaceListing[] }>(
    `${MEDILOOP_API_BASE}/api/supplier/marketplace/listings`,
  );
}

export async function fetchSupplierCatalogPublishGuard(
  catalogItemId: string,
): Promise<SupplierMarketplacePublishGuard> {
  return await fetchJson<SupplierMarketplacePublishGuard>(
    `${MEDILOOP_API_BASE}/api/supplier/marketplace/catalog/${encodeURIComponent(catalogItemId)}/publish-guard`,
  );
}

export async function createSupplierListingFromCatalog(
  catalogItemId: string,
): Promise<{ listing: SupplierMarketplaceListing }> {
  return await fetchJson<{ listing: SupplierMarketplaceListing }>(
    `${MEDILOOP_API_BASE}/api/supplier/marketplace/listings/from-catalog`,
    {
      method: "POST",
      body: JSON.stringify({ catalogItemId }),
    },
  );
}

export async function publishSupplierMarketplaceListing(
  listingId: string,
): Promise<{ listing: SupplierMarketplaceListing }> {
  return await fetchJson<{ listing: SupplierMarketplaceListing }>(
    `${MEDILOOP_API_BASE}/api/supplier/marketplace/listings/${encodeURIComponent(listingId)}/publish`,
    { method: "POST" },
  );
}

export async function unpublishSupplierMarketplaceListing(
  listingId: string,
): Promise<{ listing: SupplierMarketplaceListing }> {
  return await fetchJson<{ listing: SupplierMarketplaceListing }>(
    `${MEDILOOP_API_BASE}/api/supplier/marketplace/listings/${encodeURIComponent(listingId)}/unpublish`,
    { method: "POST" },
  );
}

export function supplierComplianceStatusLabel(
  status: SupplierMarketplaceComplianceStatus | null | undefined,
): string {
  switch (status) {
    case "eligible":
      return "Eligible";
    case "blocked_rx":
      return "Blocked: prescription required";
    case "blocked_secured":
      return "Blocked: secured prescription";
    case "blocked_controlled":
      return "Blocked: controlled substance";
    case "blocked_restricted":
      return "Blocked: restricted";
    case "blocked_missing_data":
      return "Blocked: missing data";
    case "manual_review_required":
      return "Manual review required";
    default:
      return "Unknown";
  }
}
