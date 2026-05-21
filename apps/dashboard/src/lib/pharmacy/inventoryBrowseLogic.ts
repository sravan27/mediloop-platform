import type {
  ListPharmacyStockParams,
  PharmacyStockAvailabilityStatus,
} from "@/services/pharmacyInventoryApi";

export type InventorySortKey = "low_stock" | "name" | "updated";

export type InventoryBrowseFilters = {
  search?: string;
  status?: PharmacyStockAvailabilityStatus | "all";
  lowStock?: boolean;
  underOrder?: boolean;
  discontinued?: boolean;
};

export function buildInventoryListParams(
  filters: InventoryBrowseFilters,
  sortBy: InventorySortKey,
  sortDir: "asc" | "desc",
  page: number,
  itemsPerPage: number,
): ListPharmacyStockParams {
  return {
    search: filters.search?.trim() || undefined,
    status: filters.status && filters.status !== "all" ? filters.status : undefined,
    lowStock: filters.lowStock || undefined,
    underOrder: filters.underOrder || undefined,
    discontinued: filters.discontinued || undefined,
    sortBy,
    sortDir,
    limit: itemsPerPage,
    offset: (page - 1) * itemsPerPage,
  };
}

export function inventoryHasActiveFilters(filters: InventoryBrowseFilters): boolean {
  return Boolean(
    filters.search?.trim() ||
      (filters.status && filters.status !== "all") ||
      filters.lowStock ||
      filters.underOrder ||
      filters.discontinued,
  );
}
