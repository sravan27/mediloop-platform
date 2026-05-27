/**
 * canPublishStockItemToMarketplace — compliance guard unit tests.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  evaluateMarketplacePublishGuard,
  evaluateMarketplaceStockEligibility,
  type StockPublishGuardRow,
} from "../../../backend/modules/prescriptions/compliance/pharmacyMarketplacePublishGuard.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function baseRow(overrides: Partial<StockPublishGuardRow> = {}): StockPublishGuardRow {
  return {
    stockItemId: "11111111-1111-4111-8111-111111111111",
    pharmacyTenantId: "66666666-6666-4666-8666-666666666666",
    medicationName: "Vitamin C",
    medicationCatalogId: null,
    quantityAvailable: 5,
    expiryDate: null,
    salePrice: 9.99,
    catalogIsActive: true,
    flags: {
      prescriptionRequired: false,
      securedPrescriptionRequired: false,
      controlledSubstanceFlag: false,
      availabilityStatus: "in_stock",
    },
    existingPublicTitle: "Vitamin C",
    existingPublicPrice: "12.00",
    existingCategoryLabel: "Wellness",
    ...overrides,
  };
}

Deno.test("Rx blocked even with merchandising complete", testOpts, () => {
  const result = evaluateMarketplacePublishGuard(
    baseRow({
      flags: {
        ...baseRow().flags,
        prescriptionRequired: true,
      },
    }),
  );
  assertEquals(result.allowed, false);
  assertEquals(result.complianceStatus, "blocked_rx");
});

Deno.test("secured prescription blocked", testOpts, () => {
  const result = evaluateMarketplaceStockEligibility(
    baseRow({
      flags: {
        ...baseRow().flags,
        securedPrescriptionRequired: true,
      },
    }),
  );
  assertEquals(result.complianceStatus, "blocked_secured");
});

Deno.test("controlled substance blocked", testOpts, () => {
  const result = evaluateMarketplaceStockEligibility(
    baseRow({
      flags: {
        ...baseRow().flags,
        controlledSubstanceFlag: true,
      },
    }),
  );
  assertEquals(result.complianceStatus, "blocked_controlled");
});

Deno.test("zero stock blocked", testOpts, () => {
  const result = evaluateMarketplaceStockEligibility(
    baseRow({ quantityAvailable: 0 }),
  );
  assertEquals(result.allowed, false);
});

Deno.test("missing category blocks publish", testOpts, () => {
  const result = evaluateMarketplacePublishGuard(
    baseRow({ existingCategoryLabel: null }),
  );
  assertEquals(result.allowed, false);
  assertEquals(result.complianceStatus, "blocked_missing_data");
});

Deno.test("eligible parapharmacy passes publish guard", testOpts, () => {
  const result = evaluateMarketplacePublishGuard(baseRow());
  assertEquals(result.allowed, true);
  assertEquals(result.complianceStatus, "eligible");
});
