import type { MedicationCatalogSortKey } from "@/services/pharmacyMedicationCatalogApi";

export type MedicationCatalogSegment = "pharmacy" | "parapharmacy";

export type MedicationCatalogBrowseFilters = {
  search?: string;
  catalogSegment?: MedicationCatalogSegment;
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
    catalogSegment: filters.catalogSegment,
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

export function buildMedicationCatalogFacetParams(
  filters: MedicationCatalogBrowseFilters,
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
  };
}

export function medicationCatalogHasActiveFilters(
  filters: MedicationCatalogBrowseFilters,
): boolean {
  return Boolean(
    filters.search?.trim() ||
      filters.catalogSegment ||
      filters.sourceSystem ||
      filters.country?.trim() ||
      filters.dosageForm?.trim() ||
      filters.atcCode?.trim() ||
      filters.prescriptionRequired !== undefined ||
      filters.securedPrescriptionRequired !== undefined ||
      filters.controlledSubstanceFlag !== undefined,
  );
}

export const MEDICATION_CATALOG_CATEGORIES: Array<{
  segment: MedicationCatalogSegment;
  label: string;
  icon: string;
}> = [
  { segment: "pharmacy", label: "Pharmacy", icon: "💊" },
  { segment: "parapharmacy", label: "Parapharmacy", icon: "🧴" },
];
