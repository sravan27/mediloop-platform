import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  evaluateMedicationImportSync,
  isManualImportProtected,
  mergeCatalogMetadataForImport,
} from "../../../backend/modules/medication/services/medicationImportSyncPolicy.ts";
import type { NormalizedMedicationRecord } from "../../../backend/modules/medication/types/normalizedMedication.ts";

const baseRecord: NormalizedMedicationRecord = {
  code: "3400930000000",
  codeSystem: "CIP13",
  sourceSystem: "BDPM",
  sourceIdentifier: "cip-3400930000000",
  name: "Test pack",
  prescriptionRequired: true,
};

Deno.test("evaluateMedicationImportSync skips identical source hash", () => {
  const d = evaluateMedicationImportSync({
    contentHash: "abc",
    previousSourceHash: "abc",
    record: baseRecord,
    catalog: null,
  });
  assertEquals(d.action, "skip");
});

Deno.test("evaluateMedicationImportSync inserts when no catalog row", () => {
  const d = evaluateMedicationImportSync({
    contentHash: "new",
    previousSourceHash: null,
    record: baseRecord,
    catalog: null,
  });
  assertEquals(d.action, "insert");
});

Deno.test("evaluateMedicationImportSync skips when catalog lastContentHash matches", () => {
  const d = evaluateMedicationImportSync({
    contentHash: "current-hash",
    previousSourceHash: "stale-newer-source-hash",
    record: baseRecord,
    catalog: {
      id: "cat-1",
      contentHashHint: "current-hash",
      sourceIdentifier: "cip-3400930000000",
      metadata: { lastContentHash: "current-hash" },
      isActive: true,
    },
  });
  assertEquals(d.action, "skip");
});

Deno.test("evaluateMedicationImportSync updates when hash changed (encoding fix path)", () => {
  const d = evaluateMedicationImportSync({
    contentHash: "new-hash",
    previousSourceHash: "old-hash",
    record: baseRecord,
    catalog: {
      id: "cat-1",
      contentHashHint: "old-hash",
      sourceIdentifier: "cip-3400930000000",
      metadata: { lastContentHash: "old-hash" },
      isActive: true,
    },
  });
  assertEquals(d.action, "update");
});

Deno.test("evaluateMedicationImportSync conflicts on manualOverride", () => {
  const d = evaluateMedicationImportSync({
    contentHash: "new-hash",
    previousSourceHash: "old-hash",
    record: baseRecord,
    catalog: {
      id: "cat-1",
      contentHashHint: "old-hash",
      sourceIdentifier: "cip-3400930000000",
      metadata: { manualOverride: true },
      isActive: true,
    },
  });
  assertEquals(d.action, "conflict");
});

Deno.test("evaluateMedicationImportSync conflicts on source_identifier mismatch", () => {
  const d = evaluateMedicationImportSync({
    contentHash: "new-hash",
    previousSourceHash: null,
    record: baseRecord,
    catalog: {
      id: "cat-1",
      contentHashHint: null,
      sourceIdentifier: "cip-other",
      metadata: {},
      isActive: true,
    },
  });
  assertEquals(d.action, "conflict");
});

Deno.test("mergeCatalogMetadataForImport preserves manualOverride", () => {
  const merged = mergeCatalogMetadataForImport(
    { manualOverride: true, lastContentHash: "old" },
    { manualOverride: false, bdpmCis: "60001" },
    "new-hash",
  );
  assertEquals(merged.manualOverride, true);
  assertEquals(merged.lastContentHash, "new-hash");
  assertEquals(merged.bdpmCis, "60001");
});

Deno.test("mergeCatalogMetadataForImport preserves curatedDisplayName", () => {
  const merged = mergeCatalogMetadataForImport(
    { curatedDisplayName: "Operator label", lastContentHash: "old" },
    { curatedDisplayName: "BDPM label", bdpmCis: "60001" },
    "new-hash",
  );
  assertEquals(merged.curatedDisplayName, "Operator label");
  assertEquals(merged.lastContentHash, "new-hash");
});
