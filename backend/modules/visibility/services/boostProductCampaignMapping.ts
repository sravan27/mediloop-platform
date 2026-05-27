/**
 * Maps boost product catalog keys to visibility_campaign template keys.
 * Purchased boosts will instantiate campaigns from these templates (future PR).
 */

const BOOST_PRODUCT_TO_TEMPLATE: Record<string, string> = {
  featured_pharmacy_profile: "featured_pharmacy_profile",
  express_delivery_highlight: "express_delivery_highlight",
  extended_hours_highlight: "extended_hours_highlight",
  pharmacy_service_highlight: "pharmacy_service_highlight",
  marketplace_featured_seller: "marketplace_featured_seller",
  featured_supplier: "featured_supplier",
  sponsored_supplier_product: "sponsored_supplier_product",
  seasonal_supplier_campaign: "seasonal_supplier_campaign",
  supplier_category_placement: "category_placement",
  sponsored_marketplace_product: "sponsored_marketplace_product",
  featured_marketplace_product: "featured_marketplace_product",
  category_featured_product: "category_featured_product",
};

export function visibilityTemplateKeyForBoostProduct(productKey: string): string | null {
  return BOOST_PRODUCT_TO_TEMPLATE[productKey] ?? null;
}

export function assertBoostProductTemplateMapping(
  productKey: string,
  visibilityTemplateKey: string,
): void {
  const expected = visibilityTemplateKeyForBoostProduct(productKey);
  if (expected && expected !== visibilityTemplateKey) {
    throw new Error(
      `Boost product ${productKey} must map to template ${expected}, got ${visibilityTemplateKey}`,
    );
  }
}

export const BOOST_PRODUCT_TEMPLATE_KEYS = Object.keys(BOOST_PRODUCT_TO_TEMPLATE);
