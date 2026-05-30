import type { CatalogProduct } from "./types";
import { filterPublicCatalogProducts } from "./catalogCompliance";

export interface PublicMarketplaceListingDto {
  listingId?: string;
  publicTitle: string;
  publicSubtitle: string | null;
  publicDescription: string | null;
  publicPrice: string | null;
  currency: string;
  imageUrl: string | null;
  categoryLabel: string | null;
  regulatoryType: string;
  pharmacyDisplayName?: string;
  pharmacyTenantId?: string;
  supplierDisplayName?: string;
  supplierTenantId?: string;
  sellerType?: "pharmacy" | "supplier";
}

export const DEFAULT_MEDILOOP_API_BASE = "http://localhost:8000";

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Mediloop API ${response.status}: ${response.statusText}`);
  }
  return response.json() as Promise<T>;
}

export function mapPublicListingToCatalogProduct(
  item: PublicMarketplaceListingDto,
): CatalogProduct {
  const price = item.publicPrice != null ? Number(item.publicPrice) : 0;
  const regulationType = item.regulatoryType as CatalogProduct["regulationType"];
  const sellerLabel = item.supplierDisplayName ?? item.pharmacyDisplayName;

  return {
    id: item.listingId ?? `mp-${item.publicTitle}`,
    name: item.publicTitle,
    description:
      item.publicDescription ??
      item.publicSubtitle ??
      (sellerLabel ? `Sold by ${sellerLabel}` : "Marketplace listing"),
    price: Number.isFinite(price) ? price : 0,
    image: item.imageUrl ?? "",
    category: item.categoryLabel ?? "Parapharmacy",
    subcategory: item.categoryLabel ?? "Marketplace",
    type: regulationType ?? "parapharmacy",
    brand: sellerLabel ?? "Mediloop",
    stock: 1,
    regulationType: regulationType ?? "parapharmacy",
    visibility: "public_marketplace",
    marketplaceDisplayMode: "purchasable",
  };
}

export type FetchPublicMarketplaceListingsOptions = {
  apiBase?: string;
  limit?: number;
};

export async function fetchPublicMarketplaceListings(
  options: FetchPublicMarketplaceListingsOptions = {},
): Promise<CatalogProduct[]> {
  const apiBase = stripTrailingSlash(options.apiBase ?? DEFAULT_MEDILOOP_API_BASE);
  const limit = options.limit ?? 100;

  try {
    const response = await fetchJson<{ items: PublicMarketplaceListingDto[] }>(
      `${apiBase}/api/public/marketplace/listings?limit=${limit}`,
    );
    return (response.items ?? []).map(mapPublicListingToCatalogProduct);
  } catch {
    return [];
  }
}

export async function fetchPublicMarketplaceCatalog(
  options: FetchPublicMarketplaceListingsOptions = {},
): Promise<CatalogProduct[]> {
  const listings = await fetchPublicMarketplaceListings(options);
  return filterPublicCatalogProducts(listings);
}
