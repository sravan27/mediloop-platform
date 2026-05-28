import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  evaluateSupplierCatalogMarketplaceEligibility,
  type SupplierCatalogPublishGuardRow,
} from "../../../backend/modules/supplier/compliance/supplierMarketplacePublishGuard.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function baseRow(
  overrides: Partial<SupplierCatalogPublishGuardRow> = {},
): SupplierCatalogPublishGuardRow {
  return {
    catalogItemId: "11111111-1111-4111-8111-111111111111",
    supplierTenantId: "22222222-2222-4222-8222-222222222222",
    supplierSku: "SKU-1",
    displayName: "Vitamin D",
    status: "active",
    availabilityStatus: "available",
    regulatoryType: "parapharmacy",
    productType: "parapharmacy",
    complianceStatus: null,
    category: "Supplements",
    unitPrice: "12.99",
    medicationCatalogId: null,
    prescriptionRequired: false,
    securedPrescriptionRequired: false,
    controlledSubstanceFlag: false,
    existingPublicTitle: null,
    existingPublicPriceCents: null,
    existingCategory: null,
    ...overrides,
  };
}

Deno.test("eligible OTC parapharmacy product passes guard", testOpts, () => {
  const result = evaluateSupplierCatalogMarketplaceEligibility(baseRow());
  assertEquals(result.allowed, true);
  assertEquals(result.complianceStatus, "eligible");
});

Deno.test("prescription regulatory type blocked even if entitled", testOpts, () => {
  const result = evaluateSupplierCatalogMarketplaceEligibility(
    baseRow({ regulatoryType: "prescription_required" }),
  );
  assertEquals(result.allowed, false);
  assertEquals(result.complianceStatus, "blocked_rx");
});

Deno.test("medication product type blocked", testOpts, () => {
  const result = evaluateSupplierCatalogMarketplaceEligibility(
    baseRow({ productType: "medication" }),
  );
  assertEquals(result.allowed, false);
  assertEquals(result.complianceStatus, "blocked_rx");
});

Deno.test("inactive catalog item blocked", testOpts, () => {
  const result = evaluateSupplierCatalogMarketplaceEligibility(
    baseRow({ status: "draft" }),
  );
  assertEquals(result.allowed, false);
  assertEquals(result.complianceStatus, "blocked_missing_data");
});
