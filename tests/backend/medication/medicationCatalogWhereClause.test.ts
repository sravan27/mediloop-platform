/**
 * medication_catalog WHERE builder — catalogSegment mapping.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildMedicationCatalogWhereClause } from "../../../backend/modules/medication/repositories/medicationCatalogWhereClause.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test("pharmacy segment filters non-parapharmacy rows", testOpts, () => {
  const { where } = buildMedicationCatalogWhereClause({
    catalogSegment: "pharmacy",
  });
  assertEquals(where.includes("is_parapharmacy = false"), true);
});

Deno.test("parapharmacy segment filters parapharmacy rows", testOpts, () => {
  const { where } = buildMedicationCatalogWhereClause({
    catalogSegment: "parapharmacy",
  });
  assertEquals(where.includes("is_parapharmacy = true"), true);
});

Deno.test("subcategory applies dedicated SQL predicate", testOpts, () => {
  const { where } = buildMedicationCatalogWhereClause({
    catalogSubcategory: "prescription_medications",
  });
  assertEquals(
    where.some((clause) => clause.includes("prescription_required = true")),
    true,
  );
});
