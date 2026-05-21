import type {
  ListMarketplaceProductsParams,
  MarketplaceCatalogSegment,
  MarketplaceListingSubcategory,
  MarketplaceRegulationType,
  MarketplaceSortKey,
} from "@/services/pharmacyMarketplaceProductsApi";

export type { MarketplaceCatalogSegment, MarketplaceListingSubcategory } from "@/lib/pharmacy/marketplaceProductCategoryTree";
export {
  MARKETPLACE_PRODUCT_CATEGORY_TREE,
  marketplaceSubcategoryLabel,
} from "@/lib/pharmacy/marketplaceProductCategoryTree";

export type MarketplaceBrowseFilters = {
  search?: string;
  catalogSegment?: MarketplaceCatalogSegment;
  listingSubcategory?: MarketplaceListingSubcategory;
  visible?: "all" | "visible" | "hidden";
  regulatoryType?: MarketplaceRegulationType | "";
  lowStock?: boolean;
};

export function marketplaceHasActiveFilters(
  filters: MarketplaceBrowseFilters,
): boolean {
  return Boolean(
    filters.search?.trim() ||
      filters.catalogSegment ||
      filters.listingSubcategory ||
      (filters.visible && filters.visible !== "all") ||
      filters.regulatoryType ||
      filters.lowStock,
  );
}

export function buildMarketplaceFacetParams(filters: MarketplaceBrowseFilters) {
  return {
    search: filters.search?.trim() || undefined,
    regulatoryType: filters.regulatoryType || undefined,
    lowStock: filters.lowStock || undefined,
  };
}

export function buildMarketplaceListParams(
  filters: MarketplaceBrowseFilters,
  sortBy: MarketplaceSortKey,
  sortDir: "asc" | "desc",
  page: number,
  pageSize: number,
): ListMarketplaceProductsParams {
  const sub = filters.listingSubcategory;
  const pubVisible =
    sub === "published" ? true : sub === "unpublished" ? false : undefined;
  const pubHidden = sub === "unpublished" ? true : undefined;

  return {
    search: filters.search?.trim() || undefined,
    catalogSegment: sub && sub !== "published" && sub !== "unpublished"
      ? undefined
      : filters.catalogSegment,
    listingSubcategory: sub && sub !== "published" && sub !== "unpublished"
      ? sub
      : undefined,
    visible: pubVisible ?? (filters.visible === "visible" ? true : undefined),
    hidden: pubHidden ?? (filters.visible === "hidden" ? true : undefined),
    regulatoryType: filters.regulatoryType || undefined,
    lowStock: filters.lowStock || undefined,
    sortBy,
    sortDir,
    limit: pageSize,
    offset: Math.max(0, (page - 1) * pageSize),
  };
}
