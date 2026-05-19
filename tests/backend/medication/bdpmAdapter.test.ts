import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { bdpmMedicationAdapter } from "../../../backend/modules/medication/adapters/bdpmMedicationAdapter.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({ name: "BdpmMedicationAdapter parses fixture", ...testOpts }, async () => {
  const result = await bdpmMedicationAdapter.parseFromFixtures({});
  assertEquals(result.sourceVersion, "fixture-bdpm-v1");
  assertEquals(result.records.length >= 3, true);
  assertEquals(result.records[0].sourceSystem, "BDPM");
  const controlled = result.records.find((r) => r.isControlled);
  assertEquals(controlled?.prescriptionRequired, true);
  assertEquals(controlled?.requiresSecureFlow, true);
});
