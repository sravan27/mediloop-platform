import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  formatMedicationImportCliReport,
  summarizeNormalizedRecord,
} from "../../../backend/modules/medication/services/medicationImportReporting.ts";
import type { MedicationImportReport } from "../../../backend/modules/medication/types/normalizedMedication.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({
  name: "formatMedicationImportCliReport includes batchId and runMode",
  ...testOpts,
}, () => {
  const report: MedicationImportReport = {
    batchId: "batch-uuid-1",
    sourceSystem: "BDPM",
    sourceVersion: "bdpm-2026-05-19",
    dryRun: false,
    stats: {
      parsed: 3,
      inserted: 2,
      updated: 0,
      skipped: 1,
      conflicts: 0,
      errors: 0,
    },
    conflictSourceIdentifiers: [],
    errorMessages: [],
    filesProcessed: ["CIS_CIP_bdpm.txt"],
    warnings: ["warn-1"],
  };

  const cli = formatMedicationImportCliReport(report);
  assertEquals(cli.batchId, "batch-uuid-1");
  assertEquals(cli.runMode, "apply");
  assertEquals(cli.dryRun, false);
  assertEquals(cli.filesProcessed, ["CIS_CIP_bdpm.txt"]);
  assertEquals(cli.warnings, ["warn-1"]);
});

Deno.test({
  name: "summarizeNormalizedRecord strips metadata overflow",
  ...testOpts,
}, () => {
  const summary = summarizeNormalizedRecord({
    code: "3400930000000",
    codeSystem: "CIP13",
    sourceSystem: "BDPM",
    sourceIdentifier: "cip-1",
    name: "Product",
    metadata: { internal: "secret" },
  });
  assertEquals(summary.code, "3400930000000");
  assertEquals("metadata" in summary, false);
});
