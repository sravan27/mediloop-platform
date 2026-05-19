import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { resolvePackageSizeForRefillCalculation } from "../../../backend/modules/medication/services/medicationPackageSize.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({
  name: "resolvePackageSize prefers packageUnitCount",
  ...testOpts,
}, () => {
  const r = resolvePackageSizeForRefillCalculation({
    packageUnitCount: 30,
    catalogBoxSize: 16,
    catalogUnit: "comprimé",
  });
  assertEquals(r.boxSize, 30);
  assertEquals(r.source, "catalog");
});

Deno.test({
  name: "resolvePackageSize falls back to item box_size",
  ...testOpts,
}, () => {
  const r = resolvePackageSizeForRefillCalculation({
    itemBoxSize: 28,
    prescribedUnit: "gélule",
  });
  assertEquals(r.boxSize, 28);
  assertEquals(r.source, "prescription_item");
});

Deno.test({
  name: "resolvePackageSize last resort prescribed quantity",
  ...testOpts,
}, () => {
  const r = resolvePackageSizeForRefillCalculation({
    prescribedQuantity: 14,
    prescribedUnit: "unit",
  });
  assertEquals(r.boxSize, 14);
  assertEquals(r.source, "fallback");
});
