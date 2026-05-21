/**
 * Marketplace browse category tree — aligned with public /products sidebar.
 */

export type MarketplaceCatalogSegment = "pharmacy" | "parapharmacy";

export type MarketplaceListingSubcategory =
  | "otc_medicines"
  | "allergy_relief"
  | "chronic_care"
  | "medical_devices"
  | "skincare"
  | "vitamins_supplements"
  | "baby_care"
  | "first_aid"
  | "published"
  | "unpublished";

export interface MarketplaceSubcategoryDef {
  key: MarketplaceListingSubcategory;
  label: string;
  conditionSql: string;
}

export interface MarketplaceCategoryDef {
  segment: MarketplaceCatalogSegment;
  label: string;
  icon: string;
  subcategories: MarketplaceSubcategoryDef[];
}

const PHARMACY_SUBCATEGORIES: MarketplaceSubcategoryDef[] = [
  {
    key: "otc_medicines",
    label: "OTC Medicines",
    conditionSql:
      "COALESCE(mc.is_parapharmacy, false) = false AND COALESCE(mc.is_otc, true) = true",
  },
  {
    key: "allergy_relief",
    label: "Allergy Relief",
    conditionSql:
      "COALESCE(mc.is_parapharmacy, false) = false AND mc.atc_code IS NOT NULL AND mc.atc_code ILIKE 'R01%'",
  },
  {
    key: "chronic_care",
    label: "Chronic Care",
    conditionSql:
      "COALESCE(mc.is_parapharmacy, false) = false AND mc.atc_code IS NOT NULL AND (mc.atc_code ILIKE 'C%' OR mc.atc_code ILIKE 'A10%' OR mc.atc_code ILIKE 'H03%' OR mc.atc_code ILIKE 'N03%')",
  },
  {
    key: "medical_devices",
    label: "Medical Devices",
    conditionSql: "l.regulatory_type = 'medical_device'",
  },
];

function parapharmacyClassMatch(classes: string[]): string {
  const literals = classes.map((c) => `'${c.replace(/'/g, "''")}'`).join(", ");
  return (
    `(COALESCE(mc.is_parapharmacy, false) = true OR l.regulatory_type IN ('parapharmacy', 'wellness', 'cosmetic', 'supplement', 'fitness'))
     AND LOWER(COALESCE(l.category_label, mc.metadata->>'productClass', mc.metadata->>'product_class', '')) IN (${literals})`
  );
}

const PARAPHARMACY_SUBCATEGORIES: MarketplaceSubcategoryDef[] = [
  {
    key: "skincare",
    label: "Skincare",
    conditionSql: parapharmacyClassMatch([
      "skincare",
      "skin_care",
      "face_care",
      "body_care",
    ]),
  },
  {
    key: "vitamins_supplements",
    label: "Vitamins & Supplements",
    conditionSql: parapharmacyClassMatch([
      "vitamins",
      "supplements",
      "vitamin",
      "probiotics",
    ]),
  },
  {
    key: "baby_care",
    label: "Baby Care",
    conditionSql: parapharmacyClassMatch(["baby_care", "baby", "diapers"]),
  },
  {
    key: "first_aid",
    label: "First Aid",
    conditionSql: parapharmacyClassMatch(["first_aid", "firstaid", "bandages"]),
  },
];

const PUBLICATION_SUBCATEGORIES: MarketplaceSubcategoryDef[] = [
  {
    key: "published",
    label: "Published (visible)",
    conditionSql: "COALESCE(l.is_publicly_visible, false) = true",
  },
  {
    key: "unpublished",
    label: "Draft / hidden",
    conditionSql: "COALESCE(l.is_publicly_visible, false) = false",
  },
];

export const MARKETPLACE_PRODUCT_CATEGORY_TREE: MarketplaceCategoryDef[] = [
  {
    segment: "parapharmacy",
    label: "Parapharmacy",
    icon: "🧴",
    subcategories: PARAPHARMACY_SUBCATEGORIES,
  },
  {
    segment: "pharmacy",
    label: "Pharmacy",
    icon: "💊",
    subcategories: PHARMACY_SUBCATEGORIES,
  },
];

/** Cross-cutting publication filters shown under Categories. */
export const MARKETPLACE_PUBLICATION_FILTERS = PUBLICATION_SUBCATEGORIES;

const SUB_BY_KEY = new Map<MarketplaceListingSubcategory, MarketplaceSubcategoryDef>();
for (const cat of MARKETPLACE_PRODUCT_CATEGORY_TREE) {
  for (const sub of cat.subcategories) {
    SUB_BY_KEY.set(sub.key, sub);
  }
}
for (const sub of PUBLICATION_SUBCATEGORIES) {
  SUB_BY_KEY.set(sub.key, sub);
}

export function findMarketplaceSubcategoryDef(
  key: MarketplaceListingSubcategory,
): MarketplaceSubcategoryDef | undefined {
  return SUB_BY_KEY.get(key);
}

export function marketplaceSegmentForSubcategory(
  key: MarketplaceListingSubcategory,
): MarketplaceCatalogSegment | undefined {
  if (key === "published" || key === "unpublished") return undefined;
  for (const cat of MARKETPLACE_PRODUCT_CATEGORY_TREE) {
    if (cat.subcategories.some((s) => s.key === key)) return cat.segment;
  }
  return undefined;
}

export const ALL_MARKETPLACE_SUBCATEGORIES: MarketplaceSubcategoryDef[] = [
  ...PARAPHARMACY_SUBCATEGORIES,
  ...PHARMACY_SUBCATEGORIES,
  ...PUBLICATION_SUBCATEGORIES,
];
