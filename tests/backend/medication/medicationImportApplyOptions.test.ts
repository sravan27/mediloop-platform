import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  prepareImportRecords,
  resolveChunkSize,
  isOutboxDisabledForImport,
} from "../../../backend/modules/medication/services/medicationImportApplyOptions.ts";
import type { NormalizedMedicationRecord } from "../../../backend/modules/medication/types/normalizedMedication.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
function row(active: boolean): NormalizedMedicationRecord {
  return {
    code: "3400930000000",
    codeSystem: "CIP13",
    sourceSystem: "BDPM",
    sourceIdentifier: `cip-${active ? "a" : "b"}`,
    name: "Test",
    isActive: active,
  };
}

Deno.test("prepareImportRecords filters inactive and limit", testOpts, () => {
  const input = [row(true), row(false), row(true), row(true)];
  const { records, excludedInactive, excludedByLimit } = prepareImportRecords(
    input,
    { onlyActive: true, limit: 2 },
  );
  assertEquals(records.length, 2);
  assertEquals(excludedInactive, 1);
  assertEquals(excludedByLimit, 1);
});

Deno.test("resolveChunkSize clamps", testOpts, () => {
  assertEquals(resolveChunkSize({}), 500);
  assertEquals(resolveChunkSize({ chunkSize: 10 }), 10);
  assertEquals(resolveChunkSize({ chunkSize: 99_999 }), 5_000);
});

Deno.test("isOutboxDisabledForImport respects env", testOpts, () => {
  const prev = Deno.env.get("MEDICATION_IMPORT_DISABLE_OUTBOX");
  try {
    Deno.env.set("MEDICATION_IMPORT_DISABLE_OUTBOX", "true");
    assertEquals(isOutboxDisabledForImport({}), true);
    assertEquals(isOutboxDisabledForImport({ disableOutbox: false }), false);
  } finally {
    if (prev == null) Deno.env.delete("MEDICATION_IMPORT_DISABLE_OUTBOX");
    else Deno.env.set("MEDICATION_IMPORT_DISABLE_OUTBOX", prev);
  }
});
