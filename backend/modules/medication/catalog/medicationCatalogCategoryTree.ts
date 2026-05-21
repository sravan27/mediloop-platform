/**
 * Databank category tree — mirrors public /products sidebar (Pharmacy / Parapharmacy).
 * Subcategory keys map to SQL conditions for search + facet counts.
 */

import type { MedicationCatalogSegment } from "../types/medicationCatalogSegment.ts";

export type MedicationCatalogSubcategory =
  | "prescription_medications"
  | "allergy_relief"
  | "chronic_care"
  | "specialty_medications"
  | "skincare"
  | "vitamins_supplements"
  | "baby_care"
  | "first_aid";

export interface MedicationCatalogSubcategoryDef {
  key: MedicationCatalogSubcategory;
  label: string;
  /** SQL predicate (no leading AND). Must be safe — keys are server-controlled. */
  conditionSql: string;
}

export interface MedicationCatalogCategoryDef {
  segment: MedicationCatalogSegment;
  label: string;
  icon: string;
  subcategories: MedicationCatalogSubcategoryDef[];
}

/** Pharmacy = regulated medicines (not parapharmacy). */
const PHARMACY_SUBCATEGORIES: MedicationCatalogSubcategoryDef[] = [
  {
    key: "prescription_medications",
    label: "Prescription Medications",
    conditionSql:
      "is_parapharmacy = false AND prescription_required = true",
  },
  {
    key: "allergy_relief",
    label: "Allergy Relief",
    conditionSql:
      "is_parapharmacy = false AND atc_code IS NOT NULL AND atc_code ILIKE 'R01%'",
  },
  {
    key: "chronic_care",
    label: "Chronic Care",
    conditionSql:
      "is_parapharmacy = false AND atc_code IS NOT NULL AND (atc_code ILIKE 'C%' OR atc_code ILIKE 'A10%' OR atc_code ILIKE 'H03%' OR atc_code ILIKE 'N03%')",
  },
  {
    key: "specialty_medications",
    label: "Specialty Medications",
    conditionSql:
      "is_parapharmacy = false AND (requires_secure_flow = true OR is_controlled = true)",
  },
];

const PARAPHARMACY_PRODUCT_CLASSES: Record<
  MedicationCatalogSubcategory,
  string[]
> = {
  skincare: ["skincare", "skin_care", "face_care", "body_care", "sun_protection"],
  vitamins_supplements: [
    "vitamins",
    "supplements",
    "vitamin",
    "probiotics",
    "omega-3",
    "multivitamins",
  ],
  baby_care: ["baby_care", "baby", "diapers", "baby_food"],
  first_aid: ["first_aid", "firstaid", "bandages", "antiseptics"],
  prescription_medications: [],
  allergy_relief: [],
  chronic_care: [],
  specialty_medications: [],
};

function parapharmacyClassCondition(labels: string[]): string {
  const literals = labels.map((l) => `'${l.replace(/'/g, "''")}'`).join(", ");
  return (
    `is_parapharmacy = true AND LOWER(COALESCE(metadata->>'productClass', metadata->>'product_class', '')) IN (${literals})`
  );
}

const PARAPHARMACY_SUBCATEGORIES: MedicationCatalogSubcategoryDef[] = [
  {
    key: "skincare",
    label: "Skincare",
    conditionSql: parapharmacyClassCondition(PARAPHARMACY_PRODUCT_CLASSES.skincare),
  },
  {
    key: "vitamins_supplements",
    label: "Vitamins & Supplements",
    conditionSql: parapharmacyClassCondition(
      PARAPHARMACY_PRODUCT_CLASSES.vitamins_supplements,
    ),
  },
  {
    key: "baby_care",
    label: "Baby Care",
    conditionSql: parapharmacyClassCondition(PARAPHARMACY_PRODUCT_CLASSES.baby_care),
  },
  {
    key: "first_aid",
    label: "First Aid",
    conditionSql: parapharmacyClassCondition(PARAPHARMACY_PRODUCT_CLASSES.first_aid),
  },
];

export const MEDICATION_CATALOG_CATEGORY_TREE: MedicationCatalogCategoryDef[] = [
  {
    segment: "pharmacy",
    label: "Pharmacy",
    icon: "💊",
    subcategories: PHARMACY_SUBCATEGORIES,
  },
  {
    segment: "parapharmacy",
    label: "Parapharmacy",
    icon: "🧴",
    subcategories: PARAPHARMACY_SUBCATEGORIES,
  },
];

const SUBCATEGORY_BY_KEY = new Map<MedicationCatalogSubcategory, MedicationCatalogSubcategoryDef>();
for (const cat of MEDICATION_CATALOG_CATEGORY_TREE) {
  for (const sub of cat.subcategories) {
    SUBCATEGORY_BY_KEY.set(sub.key, sub);
  }
}

export function findSubcategoryDef(
  key: MedicationCatalogSubcategory,
): MedicationCatalogSubcategoryDef | undefined {
  return SUBCATEGORY_BY_KEY.get(key);
}

export function segmentForSubcategory(
  key: MedicationCatalogSubcategory,
): MedicationCatalogSegment | undefined {
  for (const cat of MEDICATION_CATALOG_CATEGORY_TREE) {
    if (cat.subcategories.some((s) => s.key === key)) return cat.segment;
  }
  return undefined;
}

export const ALL_MEDICATION_CATALOG_SUBCATEGORIES: MedicationCatalogSubcategoryDef[] =
  [...PHARMACY_SUBCATEGORIES, ...PARAPHARMACY_SUBCATEGORIES];
