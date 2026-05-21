/** Sidebar tree keys — must match backend marketplaceProductCategoryTree. */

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

export const MARKETPLACE_PRODUCT_CATEGORY_TREE = [
  {
    segment: "parapharmacy" as const,
    label: "Parapharmacy",
    icon: "🧴",
    subcategories: [
      { key: "skincare" as const, label: "Skincare" },
      { key: "vitamins_supplements" as const, label: "Vitamins & Supplements" },
      { key: "baby_care" as const, label: "Baby Care" },
      { key: "first_aid" as const, label: "First Aid" },
    ],
  },
  {
    segment: "pharmacy" as const,
    label: "Pharmacy",
    icon: "💊",
    subcategories: [
      { key: "otc_medicines" as const, label: "OTC Medicines" },
      { key: "allergy_relief" as const, label: "Allergy Relief" },
      { key: "chronic_care" as const, label: "Chronic Care" },
      { key: "medical_devices" as const, label: "Medical Devices" },
    ],
  },
];

export const MARKETPLACE_PUBLICATION_FILTERS = [
  { key: "published" as const, label: "Published (visible)" },
  { key: "unpublished" as const, label: "Draft / hidden" },
];

export function marketplaceSubcategoryLabel(
  key: MarketplaceListingSubcategory,
): string {
  for (const cat of MARKETPLACE_PRODUCT_CATEGORY_TREE) {
    const hit = cat.subcategories.find((s) => s.key === key);
    if (hit) return hit.label;
  }
  return MARKETPLACE_PUBLICATION_FILTERS.find((s) => s.key === key)?.label ?? key;
}
