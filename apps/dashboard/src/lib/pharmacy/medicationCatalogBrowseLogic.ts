import type {
  MedicationCatalogSegment,
  MedicationCatalogSortKey,
} from "@/services/pharmacyMedicationCatalogApi";
import type { MedicationCatalogSubcategory } from "./medicationCatalogCategoryTree";

export type { MedicationCatalogSegment } from "@/services/pharmacyMedicationCatalogApi";
export { MEDICATION_CATALOG_CATEGORY_TREE } from "./medicationCatalogCategoryTree";

export type MedicationCatalogBrowseFilters = {
  search?: string;
  catalogSegment?: MedicationCatalogSegment;
  catalogSubcategory?: MedicationCatalogSubcategory;
  sourceSystem?: string;
  country?: string;
  dosageForm?: string;
  atcCode?: string;
};

export function buildMedicationCatalogSearchParams(
  filters: MedicationCatalogBrowseFilters,
  sortBy: MedicationCatalogSortKey,
  sortDir: "asc" | "desc",
  page: number,
  itemsPerPage: number,
) {
  return {
    search: filters.search?.trim() || undefined,
    catalogSegment: filters.catalogSubcategory
      ? undefined
      : filters.catalogSegment,
    catalogSubcategory: filters.catalogSubcategory,
    sourceSystem: filters.sourceSystem || undefined,
    country: filters.country?.trim() || undefined,
    dosageForm: filters.dosageForm?.trim() || undefined,
    atcCode: filters.atcCode?.trim() || undefined,
    sortBy,
    sortDir,
    limit: itemsPerPage,
    offset: (page - 1) * itemsPerPage,
  };
}

/** Facet counts ignore category selection (same scope as website /products). */
export function buildMedicationCatalogFacetParams(
  filters: MedicationCatalogBrowseFilters,
) {
  return {
    search: filters.search?.trim() || undefined,
    sourceSystem: filters.sourceSystem || undefined,
    country: filters.country?.trim() || undefined,
    dosageForm: filters.dosageForm?.trim() || undefined,
    atcCode: filters.atcCode?.trim() || undefined,
  };
}

export function medicationCatalogHasActiveFilters(
  filters: MedicationCatalogBrowseFilters,
): boolean {
  return Boolean(
    filters.search?.trim() ||
      filters.catalogSegment ||
      filters.catalogSubcategory ||
      filters.sourceSystem ||
      filters.country?.trim() ||
      filters.dosageForm?.trim() ||
      filters.atcCode?.trim(),
  );
}
