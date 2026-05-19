import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildNormalizedDisplayName,
  normalizeDosageForm,
  normalizeMedicationName,
  normalizeStrength,
} from "../../../backend/modules/medication/services/medicationNormalization.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({ name: "normalizeMedicationName strips accents", ...testOpts }, () => {
  assertEquals(
    normalizeMedicationName("Paracétamol 500 mg"),
    "paracetamol 500 mg",
  );
});

Deno.test({ name: "normalizeStrength collapses spacing", ...testOpts }, () => {
  assertEquals(normalizeStrength("500 mg"), "500 mg");
  assertEquals(normalizeStrength("500mg"), "500 mg");
});

Deno.test({ name: "normalizeDosageForm maps comprimé", ...testOpts }, () => {
  assertEquals(normalizeDosageForm("comprimé"), "tablet");
  assertEquals(normalizeDosageForm("gélule"), "capsule");
});

Deno.test({ name: "buildNormalizedDisplayName", ...testOpts }, () => {
  assertEquals(
    buildNormalizedDisplayName({
      brandName: "Doliprane",
      strength: "500 mg",
      dosageForm: "comprimé",
    }),
    "Doliprane 500 mg — comprimé",
  );
});
