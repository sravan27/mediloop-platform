import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildMedicationPrescribingHint } from "../../../backend/modules/medication/services/medicationPrescribingHints.ts";

Deno.test("buildMedicationPrescribingHint — oral comprimé suggests water and meals", () => {
  const hint = buildMedicationPrescribingHint({
    dosageForm: "comprimé",
    route: "oral",
    strength: "500 mg",
  });
  assertEquals(hint?.includes("Voie orale"), true);
  assertEquals(hint?.includes("eau"), true);
});

Deno.test("buildMedicationPrescribingHint — metadata posology takes priority", () => {
  const hint = buildMedicationPrescribingHint({
    dosageForm: "comprimé",
    route: "oral",
    metadata: { posologyText: "1 comprimé 3 fois par jour pendant les repas." },
  });
  assertEquals(hint, "1 comprimé 3 fois par jour pendant les repas.");
});
