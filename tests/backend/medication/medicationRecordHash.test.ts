import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { hashMedicationRecord } from "../../../backend/modules/medication/services/medicationRecordHash.ts";
import type { NormalizedMedicationRecord } from "../../../backend/modules/medication/types/normalizedMedication.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const sample: NormalizedMedicationRecord = {
  code: "60001234",
  codeSystem: "CIS",
  sourceSystem: "BDPM",
  sourceIdentifier: "cis-60001234",
  name: "Paracétamol 500 mg",
};

Deno.test({ name: "hash is stable for same record", ...testOpts }, async () => {
  const a = await hashMedicationRecord(sample);
  const b = await hashMedicationRecord({ ...sample });
  assertEquals(a, b);
  assertEquals(a.length, 64);
});

Deno.test({ name: "hash changes when strength changes", ...testOpts }, async () => {
  const a = await hashMedicationRecord(sample);
  const b = await hashMedicationRecord({ ...sample, strength: "1 g" });
  assertEquals(a === b, false);
});
