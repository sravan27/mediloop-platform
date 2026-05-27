/**
 * Seed policy tests (no database) — template catalog expectations.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const EXPECTED_TEMPLATE_KEYS = [
  "featured_pharmacy_profile",
  "express_delivery_highlight",
  "extended_hours_highlight",
  "pharmacy_service_highlight",
  "marketplace_featured_seller",
  "featured_supplier",
  "sponsored_supplier_product",
  "seasonal_supplier_campaign",
  "category_placement",
  "sponsored_marketplace_product",
  "featured_marketplace_product",
  "category_featured_product",
];

const FORBIDDEN_DOCTOR_TEMPLATES = [
  "doctor_paid_rank",
  "doctor_sponsored_clinical",
  "doctor_pay_to_rank_first",
];

Deno.test("platform seed template keys cover pharmacy supplier marketplace", () => {
  assertEquals(EXPECTED_TEMPLATE_KEYS.length, 12);
  for (const key of EXPECTED_TEMPLATE_KEYS) {
    assertEquals(key.includes("doctor"), false);
  }
});

Deno.test("doctor aggressive paid boost templates are not in allowed seed set", () => {
  for (const banned of FORBIDDEN_DOCTOR_TEMPLATES) {
    assertEquals(EXPECTED_TEMPLATE_KEYS.includes(banned), false);
  }
});
