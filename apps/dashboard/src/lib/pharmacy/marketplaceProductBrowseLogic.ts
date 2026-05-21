import type {
  ListMarketplaceProductsParams,
  MarketplaceRegulationType,
  MarketplaceSortKey,
} from "@/services/pharmacyMarketplaceProductsApi";

export type MarketplaceBrowseFilters = {
  search?: string;
  visible?: "all" | "visible" | "hidden";
  regulatoryType?: MarketplaceRegulationType | "";
  lowStock?: boolean;
};

export function marketplaceHasActiveFilters(
  filters: MarketplaceBrowseFilters,
): boolean {
  return Boolean(
    filters.search?.trim() ||
      (filters.visible && filters.visible !== "all") ||
      filters.regulatoryType ||
      filters.lowStock,
  );
}

export function buildMarketplaceListParams(
  filters: MarketplaceBrowseFilters,
  sortBy: MarketplaceSortKey,
  sortDir: "asc" | "desc",
  page: number,
  pageSize: number,
): ListMarketplaceProductsParams {
  const offset = Math.max(0, (page - 1) * pageSize);
  return {
    search: filters.search?.trim() || undefined,
    visible: filters.visible === "visible" ? true : undefined,
    hidden: filters.visible === "hidden" ? true : undefined,
    regulatoryType: filters.regulatoryType || undefined,
    lowStock: filters.lowStock || undefined,
    sortBy,
    sortDir,
    limit: pageSize,
    offset,
  };
}
