import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PHASE1_BOOST_PRODUCTS } from "../../../backend/modules/visibility/catalog/boostProductCatalog.ts";
import {
  BOOST_PRODUCT_TEMPLATE_KEYS,
  visibilityTemplateKeyForBoostProduct,
} from "../../../backend/modules/visibility/services/boostProductCampaignMapping.ts";

const EXPECTED_PRICES: Record<string, number> = {
  featured_pharmacy_profile: 4900,
  express_delivery_highlight: 2900,
  extended_hours_highlight: 1900,
  pharmacy_service_highlight: 1900,
  marketplace_featured_seller: 7900,
  featured_supplier: 19900,
  sponsored_supplier_product: 4900,
  seasonal_supplier_campaign: 29900,
  supplier_category_placement: 14900,
  sponsored_marketplace_product: 1900,
  featured_marketplace_product: 2900,
  category_featured_product: 7900,
};

Deno.test("phase 1 catalog has 12 products with EUR prices", () => {
  assertEquals(PHASE1_BOOST_PRODUCTS.length, 12);
  for (const p of PHASE1_BOOST_PRODUCTS) {
    assertEquals(p.priceCents, EXPECTED_PRICES[p.key]);
    assertEquals((p.boostWeight ?? 1.1) <= 1.15, true);
  }
});

Deno.test("no doctor paid ranking products in catalog", () => {
  for (const p of PHASE1_BOOST_PRODUCTS) {
    assertEquals(p.key.includes("doctor"), false);
    assertEquals(p.metadata?.doctor_paid_ranking ?? false, false);
  }
});

Deno.test("each product maps to a visibility template key", () => {
  for (const p of PHASE1_BOOST_PRODUCTS) {
    const mapped = visibilityTemplateKeyForBoostProduct(p.key);
    assertEquals(mapped, p.visibilityTemplateKey);
    assertEquals(BOOST_PRODUCT_TEMPLATE_KEYS.includes(p.key), true);
  }
});
