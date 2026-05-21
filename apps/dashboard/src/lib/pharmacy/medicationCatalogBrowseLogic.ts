import type { MedicationCatalogSortKey } from "@/services/pharmacyMedicationCatalogApi";

export type MedicationCatalogBrowseFilters = {
  search?: string;
  sourceSystem?: string;
  prescriptionRequired?: boolean;
  securedPrescriptionRequired?: boolean;
  controlledSubstanceFlag?: boolean;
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
    sourceSystem: filters.sourceSystem || undefined,
    prescriptionRequired: filters.prescriptionRequired,
    securedPrescriptionRequired: filters.securedPrescriptionRequired,
    controlledSubstanceFlag: filters.controlledSubstanceFlag,
    country: filters.country?.trim() || undefined,
    dosageForm: filters.dosageForm?.trim() || undefined,
    atcCode: filters.atcCode?.trim() || undefined,
    sortBy,
    sortDir,
    limit: itemsPerPage,
    offset: (page - 1) * itemsPerPage,
  };
}

export function medicationCatalogHasActiveFilters(
  filters: MedicationCatalogBrowseFilters,
): boolean {
  return Boolean(
    filters.search?.trim() ||
      filters.sourceSystem ||
      filters.country?.trim() ||
      filters.dosageForm?.trim() ||
      filters.atcCode?.trim() ||
      filters.prescriptionRequired !== undefined ||
      filters.securedPrescriptionRequired !== undefined ||
      filters.controlledSubstanceFlag !== undefined,
  );
}
