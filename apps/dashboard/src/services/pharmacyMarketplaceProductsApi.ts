/**
 * Pharmacy marketplace products API — sellable listings from stock only.
 * Never calls medication_catalog or public catalog_products endpoints.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export type MarketplaceRegulationType =
  | "otc"
  | "parapharmacy"
  | "wellness"
  | "medical_device"
  | "wearable"
  | "cosmetic"
  | "fitness"
  | "supplement"
  | "other";

export type MarketplaceSortKey = "name" | "updated" | "visibility";

export interface ApiPharmacyMarketplaceProduct {
  stockItemId: string;
  listingId: string | null;
  medicationCode: string;
  medicationCodeSystem: string;
  medicationName: string;
  medicationCatalogId: string | null;
  catalogDisplayName: string | null;
  quantityAvailable: number;
  reorderThreshold: number;
  availabilityStatus: string;
  isLowStock: boolean;
  salePrice: number | null;
  regulatoryType: MarketplaceRegulationType | null;
  publicTitle: string;
  publicSubtitle: string | null;
  publicDescription: string | null;
  publicPrice: string | null;
  imageUrl: string | null;
  categoryLabel: string | null;
  isPubliclyVisible: boolean;
  hasListing: boolean;
}

export interface ListMarketplaceProductsParams {
  search?: string;
  visible?: boolean;
  hidden?: boolean;
  regulatoryType?: MarketplaceRegulationType;
  lowStock?: boolean;
  sortBy?: MarketplaceSortKey;
  sortDir?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

export interface ListMarketplaceProductsResponse {
  items: ApiPharmacyMarketplaceProduct[];
  total: number;
}

export interface UpsertMarketplaceListingParams {
  regulatoryType?: MarketplaceRegulationType;
  publicTitle?: string;
  publicSubtitle?: string | null;
  publicDescription?: string | null;
  publicPrice?: string | number | null;
  imageUrl?: string | null;
  categoryLabel?: string | null;
  isPubliclyVisible?: boolean;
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
    const message =
      body.error ?? res.statusText ?? "Request failed.";
    const code = body.code ?? String(res.status);
    throw new PrescriptionsApiError(res.status, code, message);
  }
  return data;
}

export async function listPharmacyMarketplaceProducts(
  params: ListMarketplaceProductsParams = {},
): Promise<ListMarketplaceProductsResponse> {
  const url = new URL(`${MEDILOOP_API_BASE}/api/pharmacy/marketplace-products`);
  if (params.search) url.searchParams.set("search", params.search);
  if (params.visible) url.searchParams.set("visible", "true");
  if (params.hidden) url.searchParams.set("hidden", "true");
  if (params.regulatoryType) {
    url.searchParams.set("regulatoryType", params.regulatoryType);
  }
  if (params.lowStock) url.searchParams.set("lowStock", "true");
  if (params.sortBy) url.searchParams.set("sortBy", params.sortBy);
  if (params.sortDir) url.searchParams.set("sortDir", params.sortDir);
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  if (params.offset != null) url.searchParams.set("offset", String(params.offset));
  return await fetchJson<ListMarketplaceProductsResponse>(url.toString());
}

export async function getPharmacyMarketplaceProduct(
  stockItemId: string,
): Promise<ApiPharmacyMarketplaceProduct> {
  return await fetchJson<ApiPharmacyMarketplaceProduct>(
    `${MEDILOOP_API_BASE}/api/pharmacy/marketplace-products/${encodeURIComponent(stockItemId)}`,
  );
}

export async function upsertPharmacyMarketplaceListing(
  stockItemId: string,
  body: UpsertMarketplaceListingParams,
): Promise<ApiPharmacyMarketplaceProduct> {
  return await fetchJson<ApiPharmacyMarketplaceProduct>(
    `${MEDILOOP_API_BASE}/api/pharmacy/marketplace-products/${encodeURIComponent(stockItemId)}`,
    { method: "PUT", body: JSON.stringify(body) },
  );
}
