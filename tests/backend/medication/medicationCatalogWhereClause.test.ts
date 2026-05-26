import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildMedicationCatalogWhereClause } from "../../../backend/modules/medication/repositories/medicationCatalogWhereClause.ts";

Deno.test("medicationCatalogWhereClause — multiple country codes use ANY", () => {
  const { where, params } = buildMedicationCatalogWhereClause({
    countryCodes: ["LU", "FR"],
    activeOnly: true,
  });
  assertEquals(
    where.some((w) => w.includes("country_code = ANY")),
    true,
  );
  assertEquals(params[0], ["LU", "FR"]);
});

Deno.test("medicationCatalogWhereClause — single country uses equality", () => {
  const { where, params } = buildMedicationCatalogWhereClause({
    countryCode: "FR",
    activeOnly: true,
  });
  assertEquals(
    where.some((w) => w === "country_code = $1"),
    true,
  );
  assertEquals(params.includes("FR"), true);
});
