/** Top-level databank browse segment (aligned with public catalog pharmacy / parapharmacy). */

import type { MedicationCatalogSubcategory } from "../catalog/medicationCatalogCategoryTree.ts";

export type MedicationCatalogSegment = "pharmacy" | "parapharmacy";

export const MEDICATION_CATALOG_SEGMENTS: MedicationCatalogSegment[] = [
  "pharmacy",
  "parapharmacy",
];

export type MedicationCatalogSubcategoryCounts = Partial<
  Record<MedicationCatalogSubcategory, number>
>;

export interface MedicationCatalogSegmentFacets {
  total: number;
  subcategories: MedicationCatalogSubcategoryCounts;
}

export interface MedicationCatalogFacets {
  total: number;
  pharmacy: number;
  parapharmacy: number;
  marketplaceEligible: number;
  segments: Record<MedicationCatalogSegment, MedicationCatalogSegmentFacets>;
}
