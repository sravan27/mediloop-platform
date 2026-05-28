/**
 * Live pharmacy marketplace listings for the public /products page.
 */

import { mediloopFetchJson } from "../lib/mediloopApi.ts";
import type { CatalogProduct } from "./catalogCompliance.ts";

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

export function mapPublicListingToCatalogProduct(
  item: PublicMarketplaceListingDto,
): CatalogProduct {
  const price = item.publicPrice != null ? Number(item.publicPrice) : 0;
  const regulationType = item.regulatoryType as CatalogProduct["regulationType"];
  return {
    id: item.listingId ?? `mp-${item.publicTitle}`,
    name: item.publicTitle,
    description:
      item.publicDescription ??
      item.publicSubtitle ??
      (item.pharmacyDisplayName
        ? `Sold by ${item.pharmacyDisplayName}`
        : "Pharmacy marketplace listing"),
    price: Number.isFinite(price) ? price : 0,
    image: item.imageUrl ?? "",
    category: item.categoryLabel ?? "Parapharmacy",
    subcategory: item.categoryLabel ?? "Marketplace",
    type: regulationType ?? "parapharmacy",
    brand: item.supplierDisplayName ?? item.pharmacyDisplayName ?? "Mediloop",
    stock: 1,
    regulationType: regulationType ?? "parapharmacy",
    visibility: "public_marketplace",
    marketplaceDisplayMode: "purchasable",
  };
}

export async function fetchPublicMarketplaceListings(): Promise<CatalogProduct[]> {
  try {
    const res = await mediloopFetchJson<{ items: PublicMarketplaceListingDto[] }>(
      "/api/public/marketplace/listings?limit=100",
    );
    return (res.items ?? []).map(mapPublicListingToCatalogProduct);
  } catch {
    return [];
  }
}
