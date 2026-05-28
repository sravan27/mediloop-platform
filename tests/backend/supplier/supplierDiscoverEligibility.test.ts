import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  collectSupplierCategories,
  filterSupplierDiscoverRows,
  isSupplierDiscoverEligible,
} from "../../../backend/modules/supplier/services/supplierDiscoverEligibility.ts";
import type { SupplierDiscoverRow } from "../../../backend/modules/supplier/types/supplierDiscover.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function row(overrides: Partial<SupplierDiscoverRow> = {}): SupplierDiscoverRow {
  return {
    supplierId: "s1",
    companyName: "Acme Wholesale",
    legalName: "Acme SARL",
    tradingName: "Acme",
    logoUrl: null,
    categories: ["otc", "devices"],
    country: "LU",
    region: "Luxembourg",
    contactEmail: "buy@acme.test",
    hasActiveCatalog: true,
    marketplaceParticipation: true,
    otcCatalogAvailable: true,
    expressDeliveryAvailable: false,
    deliveryCapabilities: ["b2b_catalog"],
    fulfilmentIndicators: ["catalog_live"],
    ...overrides,
  };
}

Deno.test("filterSupplierDiscoverRows — country and category", testOpts, () => {
  const rows = [
    row({ supplierId: "lu", country: "LU", categories: ["otc"] }),
    row({ supplierId: "de", country: "DE", categories: ["devices"] }),
  ];
  const filtered = filterSupplierDiscoverRows(rows, {
    country: "LU",
    category: "otc",
  });
  assertEquals(filtered.map((r) => r.supplierId), ["lu"]);
});

Deno.test("filterSupplierDiscoverRows — otcOnly and marketplace", testOpts, () => {
  const rows = [
    row({ supplierId: "a", otcCatalogAvailable: true, marketplaceParticipation: true }),
    row({
      supplierId: "b",
      otcCatalogAvailable: false,
      marketplaceParticipation: false,
    }),
  ];
  assertEquals(
    filterSupplierDiscoverRows(rows, { otcOnly: true }).map((r) => r.supplierId),
    ["a"],
  );
  assertEquals(
    filterSupplierDiscoverRows(rows, { marketplaceEnabled: true }).map((r) =>
      r.supplierId
    ),
    ["a"],
  );
});

Deno.test("isSupplierDiscoverEligible — approved active only", testOpts, () => {
  assertEquals(
    isSupplierDiscoverEligible({
      supplierTenantStatus: "active",
      tenantActive: true,
      tenantType: "supplier",
      latestApplicationStatus: "onboarded",
    }),
    true,
  );
  assertEquals(
    isSupplierDiscoverEligible({
      supplierTenantStatus: "suspended",
      tenantActive: true,
      tenantType: "supplier",
      latestApplicationStatus: "onboarded",
    }),
    false,
  );
  assertEquals(
    isSupplierDiscoverEligible({
      supplierTenantStatus: "active",
      tenantActive: true,
      tenantType: "supplier",
      latestApplicationStatus: "rejected",
    }),
    false,
  );
});

Deno.test("collectSupplierCategories — unique sorted", testOpts, () => {
  const cats = collectSupplierCategories([
    row({ categories: ["otc", "devices"] }),
    row({ categories: ["otc", "parapharmacy"] }),
  ]);
  assertEquals(cats, ["devices", "otc", "parapharmacy"]);
});
