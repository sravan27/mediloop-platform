/**
 * Databank sidebar tree — labels aligned with public /products page.
 * Keys must match backend MedicationCatalogSubcategory.
 */

import type { MedicationCatalogSegment } from "@/services/pharmacyMedicationCatalogApi";

export type MedicationCatalogSubcategory =
  | "prescription_medications"
  | "allergy_relief"
  | "chronic_care"
  | "specialty_medications"
  | "skincare"
  | "vitamins_supplements"
  | "baby_care"
  | "first_aid";

export type MedicationCatalogCategoryNode = {
  segment: MedicationCatalogSegment;
  label: string;
  icon: string;
  subcategories: Array<{ key: MedicationCatalogSubcategory; label: string }>;
};

export const MEDICATION_CATALOG_CATEGORY_TREE: MedicationCatalogCategoryNode[] = [
  {
    segment: "pharmacy",
    label: "Pharmacy",
    icon: "💊",
    subcategories: [
      { key: "prescription_medications", label: "Prescription Medications" },
      { key: "allergy_relief", label: "Allergy Relief" },
      { key: "chronic_care", label: "Chronic Care" },
      { key: "specialty_medications", label: "Specialty Medications" },
    ],
  },
  {
    segment: "parapharmacy",
    label: "Parapharmacy",
    icon: "🧴",
    subcategories: [
      { key: "skincare", label: "Skincare" },
      { key: "vitamins_supplements", label: "Vitamins & Supplements" },
      { key: "baby_care", label: "Baby Care" },
      { key: "first_aid", label: "First Aid" },
    ],
  },
];

export function subcategoryLabel(
  segment: MedicationCatalogSegment,
  key: MedicationCatalogSubcategory,
): string | undefined {
  const cat = MEDICATION_CATALOG_CATEGORY_TREE.find((c) => c.segment === segment);
  return cat?.subcategories.find((s) => s.key === key)?.label;
}
