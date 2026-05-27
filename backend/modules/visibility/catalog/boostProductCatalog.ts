import type { BoostProductSeedDefinition } from "../types/boostProduct.ts";

const SAFETY_FOOTER =
  " Boosts improve visibility within eligible results only. They never override compliance, availability, geography, or safety rules. Sponsored or Featured labels are shown where applicable.";

/** Phase 1 boost product catalog — no doctor paid ranking SKUs. */
export const PHASE1_BOOST_PRODUCTS: BoostProductSeedDefinition[] = [
  {
    key: "featured_pharmacy_profile",
    name: "Featured Pharmacy",
    description:
      "Improved local pharmacy profile visibility with a Featured badge in eligible discovery results." +
      SAFETY_FOOTER,
    ownerType: "pharmacy",
    targetEntityType: "pharmacy",
    campaignType: "featured_profile",
    visibilityTemplateKey: "featured_pharmacy_profile",
    label: "featured",
    priceCents: 4900,
    billingPeriod: "month",
    durationDays: 30,
  },
  {
    key: "express_delivery_highlight",
    name: "Express Delivery Highlight",
    description:
      "Highlight pharmacies offering express delivery under 4 hours in eligible local results." +
      SAFETY_FOOTER,
    ownerType: "pharmacy",
    targetEntityType: "pharmacy",
    campaignType: "express_delivery_highlight",
    visibilityTemplateKey: "express_delivery_highlight",
    label: "featured",
    priceCents: 2900,
    billingPeriod: "month",
    durationDays: 30,
  },
  {
    key: "extended_hours_highlight",
    name: "Extended Hours Highlight",
    description:
      "Highlight night, weekend, and holiday availability in eligible pharmacy discovery." +
      SAFETY_FOOTER,
    ownerType: "pharmacy",
    targetEntityType: "pharmacy",
    campaignType: "service_highlight",
    visibilityTemplateKey: "extended_hours_highlight",
    label: "featured",
    priceCents: 1900,
    billingPeriod: "month",
    durationDays: 30,
  },
  {
    key: "pharmacy_service_highlight",
    name: "Pharmacy Service Highlight",
    description:
      "Highlight a service category (vaccination, rapid tests, telepharmacy, chronic care follow-up) per month." +
      SAFETY_FOOTER,
    ownerType: "pharmacy",
    targetEntityType: "pharmacy_service",
    campaignType: "service_highlight",
    visibilityTemplateKey: "pharmacy_service_highlight",
    label: "featured",
    priceCents: 1900,
    billingPeriod: "month",
    durationDays: 30,
    metadata: { per_service_category: true },
  },
  {
    key: "marketplace_featured_seller",
    name: "Marketplace Featured Seller",
    description:
      "Featured seller placement for pharmacies with eligible OTC and parapharmacy marketplace listings." +
      SAFETY_FOOTER,
    ownerType: "pharmacy",
    targetEntityType: "pharmacy",
    campaignType: "marketplace_featured_seller",
    visibilityTemplateKey: "marketplace_featured_seller",
    label: "featured",
    priceCents: 7900,
    billingPeriod: "month",
    durationDays: 30,
  },
  {
    key: "featured_supplier",
    name: "Featured Supplier",
    description:
      "Increased visibility in the pharmacy ordering portal and supplier directory." + SAFETY_FOOTER,
    ownerType: "supplier",
    targetEntityType: "supplier",
    campaignType: "featured_supplier",
    visibilityTemplateKey: "featured_supplier",
    label: "featured",
    priceCents: 19900,
    billingPeriod: "month",
    durationDays: 30,
  },
  {
    key: "sponsored_supplier_product",
    name: "Sponsored Supplier Product",
    description:
      "Sponsored placement for a supplier product in catalog and pharmacy ordering views." +
      SAFETY_FOOTER,
    ownerType: "supplier",
    targetEntityType: "supplier_product",
    campaignType: "sponsored_supplier_product",
    visibilityTemplateKey: "sponsored_supplier_product",
    label: "sponsored",
    priceCents: 4900,
    billingPeriod: "week",
    durationDays: 7,
  },
  {
    key: "seasonal_supplier_campaign",
    name: "Seasonal Supplier Campaign",
    description:
      "Seasonal campaign placement (winter care, allergy season, travel health, sports and wellness)." +
      SAFETY_FOOTER,
    ownerType: "supplier",
    targetEntityType: "supplier_product",
    campaignType: "seasonal_campaign",
    visibilityTemplateKey: "seasonal_supplier_campaign",
    label: "sponsored",
    priceCents: 29900,
    billingPeriod: "campaign",
    durationDays: 30,
  },
  {
    key: "supplier_category_placement",
    name: "Supplier Category Placement",
    description:
      "Preferred category placement in pharmacy ordering for eligible supplier catalog categories." +
      SAFETY_FOOTER,
    ownerType: "supplier",
    targetEntityType: "supplier",
    campaignType: "category_placement",
    visibilityTemplateKey: "category_placement",
    label: "sponsored",
    priceCents: 14900,
    billingPeriod: "month",
    durationDays: 30,
    metadata: { scope: "supplier_category" },
  },
  {
    key: "sponsored_marketplace_product",
    name: "Sponsored Marketplace Product",
    description:
      "Sponsored placement for an eligible public marketplace product listing." + SAFETY_FOOTER,
    ownerType: "platform",
    targetEntityType: "marketplace_product",
    campaignType: "sponsored_marketplace_product",
    visibilityTemplateKey: "sponsored_marketplace_product",
    label: "sponsored",
    priceCents: 1900,
    billingPeriod: "week",
    durationDays: 7,
  },
  {
    key: "featured_marketplace_product",
    name: "Featured Marketplace Product",
    description:
      "Featured marketplace product card and category highlight for eligible listings." +
      SAFETY_FOOTER,
    ownerType: "platform",
    targetEntityType: "marketplace_product",
    campaignType: "featured_marketplace_product",
    visibilityTemplateKey: "featured_marketplace_product",
    label: "featured",
    priceCents: 2900,
    billingPeriod: "week",
    durationDays: 7,
  },
  {
    key: "category_featured_product",
    name: "Category Featured Product",
    description:
      "Featured product placement within a marketplace category for eligible listings." +
      SAFETY_FOOTER,
    ownerType: "platform",
    targetEntityType: "marketplace_product",
    campaignType: "category_featured_product",
    visibilityTemplateKey: "category_featured_product",
    label: "featured",
    priceCents: 7900,
    billingPeriod: "month",
    durationDays: 30,
    metadata: { scope: "marketplace_category" },
  },
];
