/**
 * Pharmacy marketplace products API — sellable listings from stock only.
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
export type MarketplaceCatalogSegment = "pharmacy" | "parapharmacy";
export type MarketplaceListingSubcategory =
  | "otc_medicines"
  | "allergy_relief"
  | "chronic_care"
  | "medical_devices"
  | "skincare"
  | "vitamins_supplements"
  | "baby_care"
  | "first_aid"
  | "published"
  | "unpublished";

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
  status?: string | null;
  visibility?: string | null;
  complianceStatus?: string | null;
  hasListing: boolean;
  isParapharmacy: boolean;
}

export interface PharmacyMarketplaceFacets {
  total: number;
  pharmacy: number;
  parapharmacy: number;
  published: number;
  unpublished: number;
  segments: Record<
    MarketplaceCatalogSegment,
    { total: number; subcategories: Partial<Record<MarketplaceListingSubcategory, number>> }
  >;
}

export interface ListMarketplaceProductsParams {
  search?: string;
  catalogSegment?: MarketplaceCatalogSegment;
  listingSubcategory?: MarketplaceListingSubcategory;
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

function appendParams(url: URLSearchParams, params: ListMarketplaceProductsParams) {
  if (params.search) url.set("search", params.search);
  if (params.catalogSegment) url.set("catalogSegment", params.catalogSegment);
  if (params.listingSubcategory) {
    url.set("listingSubcategory", params.listingSubcategory);
  }
  if (params.visible) url.set("visible", "true");
  if (params.hidden) url.set("hidden", "true");
  if (params.regulatoryType) url.set("regulatoryType", params.regulatoryType);
  if (params.lowStock) url.set("lowStock", "true");
  if (params.sortBy) url.set("sortBy", params.sortBy);
  if (params.sortDir) url.set("sortDir", params.sortDir);
  if (params.limit != null) url.set("limit", String(params.limit));
  if (params.offset != null) url.set("offset", String(params.offset));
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

export async function fetchPharmacyMarketplaceFacets(
  params: Pick<
    ListMarketplaceProductsParams,
    "search" | "regulatoryType" | "lowStock"
  > = {},
): Promise<PharmacyMarketplaceFacets> {
  const qs = new URLSearchParams();
  appendParams(qs, params);
  return await fetchJson<PharmacyMarketplaceFacets>(
    `${MEDILOOP_API_BASE}/api/pharmacy/marketplace-products/facets?${qs.toString()}`,
  );
}

export async function listPharmacyMarketplaceProducts(
  params: ListMarketplaceProductsParams = {},
): Promise<ListMarketplaceProductsResponse> {
  const qs = new URLSearchParams();
  appendParams(qs, params);
  return await fetchJson<ListMarketplaceProductsResponse>(
    `${MEDILOOP_API_BASE}/api/pharmacy/marketplace-products?${qs.toString()}`,
  );
}

export async function getPharmacyMarketplaceProduct(
  stockItemId: string,
): Promise<ApiPharmacyMarketplaceProduct> {
  return await fetchJson<ApiPharmacyMarketplaceProduct>(
    `${MEDILOOP_API_BASE}/api/pharmacy/marketplace-products/${encodeURIComponent(stockItemId)}`,
  );
}

export async function publishPharmacyMarketplaceProduct(
  stockItemId: string,
): Promise<ApiPharmacyMarketplaceProduct> {
  return await fetchJson<ApiPharmacyMarketplaceProduct>(
    `${MEDILOOP_API_BASE}/api/pharmacy/marketplace-products/${encodeURIComponent(stockItemId)}/publish`,
    { method: "POST" },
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
