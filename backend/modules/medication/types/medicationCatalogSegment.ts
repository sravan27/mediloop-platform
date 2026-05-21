/** Top-level databank browse segment (aligned with public catalog pharmacy / parapharmacy). */

export type MedicationCatalogSegment = "pharmacy" | "parapharmacy";

export const MEDICATION_CATALOG_SEGMENTS: MedicationCatalogSegment[] = [
  "pharmacy",
  "parapharmacy",
];

export interface MedicationCatalogFacets {
  total: number;
  pharmacy: number;
  parapharmacy: number;
  /** Parapharmacy + OTC rows eligible for marketplace publication layer. */
  marketplaceEligible: number;
}
