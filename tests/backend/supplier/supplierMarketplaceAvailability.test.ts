/**
 * PR-6 — Supplier marketplace availability rules (unit).
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  deriveAvailabilityStatusFromQuantity,
  resolveSupplierMarketplaceAvailability,
  SUPPLIER_LOW_STOCK_THRESHOLD,
} from "../../../backend/modules/supplier/services/supplierMarketplaceAvailability.ts";

Deno.test("deriveAvailabilityStatusFromQuantity — null leaves status to caller", () => {
  assertEquals(deriveAvailabilityStatusFromQuantity(null), null);
  assertEquals(deriveAvailabilityStatusFromQuantity(undefined), null);
});

Deno.test("deriveAvailabilityStatusFromQuantity — stock bands", () => {
  assertEquals(deriveAvailabilityStatusFromQuantity(0), "out_of_stock");
  assertEquals(deriveAvailabilityStatusFromQuantity(5), "limited");
  assertEquals(
    deriveAvailabilityStatusFromQuantity(SUPPLIER_LOW_STOCK_THRESHOLD),
    "available",
  );
});

Deno.test("resolveSupplierMarketplaceAvailability — discontinued wins", () => {
  const resolved = resolveSupplierMarketplaceAvailability({
    availableQuantity: 100,
    availabilityStatus: "discontinued",
  });
  assertEquals(resolved.isPubliclyAvailable, false);
  assertEquals(resolved.publicLabel, "discontinued");
});

Deno.test("resolveSupplierMarketplaceAvailability — known zero quantity", () => {
  const resolved = resolveSupplierMarketplaceAvailability({
    availableQuantity: 0,
    availabilityStatus: "available",
  });
  assertEquals(resolved.isPubliclyAvailable, false);
  assertEquals(resolved.publicLabel, "out_of_stock");
  assertEquals(resolved.maxPurchasableQuantity, 0);
});

Deno.test("resolveSupplierMarketplaceAvailability — null quantity uses status", () => {
  const limited = resolveSupplierMarketplaceAvailability({
    availableQuantity: null,
    availabilityStatus: "limited",
  });
  assertEquals(limited.isPubliclyAvailable, true);
  assertEquals(limited.publicLabel, "limited");
  assertEquals(limited.maxPurchasableQuantity, null);

  const oos = resolveSupplierMarketplaceAvailability({
    availableQuantity: null,
    availabilityStatus: "out_of_stock",
  });
  assertEquals(oos.isPubliclyAvailable, false);
});

Deno.test("resolveSupplierMarketplaceAvailability — caps purchasable quantity", () => {
  const resolved = resolveSupplierMarketplaceAvailability({
    availableQuantity: 4,
    availabilityStatus: "available",
  });
  assertEquals(resolved.isPubliclyAvailable, true);
  assertEquals(resolved.publicLabel, "limited");
  assertEquals(resolved.maxPurchasableQuantity, 4);
});
