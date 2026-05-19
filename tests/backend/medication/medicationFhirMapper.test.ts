import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { toFhirMedication } from "../../../backend/modules/medication/fhir/medication.mapper.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({ name: "toFhirMedication shape", ...testOpts }, () => {
  const med = toFhirMedication({
    catalogId: "cat-1",
    tenantId: "tenant-1",
    reference: {
      code: "60001234",
      codeSystem: "CIS",
      name: "Paracétamol 500 mg",
      activeSubstance: "Paracétamol",
      strength: "500 mg",
      dosageForm: "comprimé",
      isActive: true,
    },
    atcCode: "N02BE01",
  });

  assertEquals(med.resourceType, "Medication");
  assertEquals(med.status, "active");
  assertEquals(med.code?.text, "Paracétamol 500 mg");
  assertEquals(med.identifier?.length, 2);
  const atc = med.code?.coding?.find((c) =>
    c.system === "http://www.whocc.no/atc"
  );
  assertEquals(atc?.code, "N02BE01");
});
