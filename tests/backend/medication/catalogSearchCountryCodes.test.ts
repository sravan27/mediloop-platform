import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { catalogSearchCountryCodesForPrescribing } from "../../../backend/modules/medication/services/catalogSearchCountryCodes.ts";

Deno.test("catalogSearchCountryCodesForPrescribing — LU includes FR BDPM", () => {
  assertEquals(catalogSearchCountryCodesForPrescribing("LU"), ["LU", "FR"]);
  assertEquals(catalogSearchCountryCodesForPrescribing("lu"), ["LU", "FR"]);
});

Deno.test("catalogSearchCountryCodesForPrescribing — FR only", () => {
  assertEquals(catalogSearchCountryCodesForPrescribing("FR"), ["FR"]);
});

Deno.test("catalogSearchCountryCodesForPrescribing — empty is unfiltered", () => {
  assertEquals(catalogSearchCountryCodesForPrescribing(undefined), undefined);
  assertEquals(catalogSearchCountryCodesForPrescribing(""), undefined);
});
