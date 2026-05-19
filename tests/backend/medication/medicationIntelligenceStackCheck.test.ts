/**
 * Unit tests for medication intelligence stack smoke checks (no live DB required).
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  resolveMedicationIntelligenceRepoRoot,
  runMedicationIntelligenceStackChecks,
} from "../../../backend/modules/medication/services/medicationIntelligenceStackCheck.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({
  name: "stack check parse-only and scripts pass without DB",
  ...testOpts,
}, async () => {
  const report = await runMedicationIntelligenceStackChecks({
    repoRoot: resolveMedicationIntelligenceRepoRoot(),
    query: undefined,
    exerciseDryRunImport: false,
    exerciseRollbackDryRun: false,
    probeHapi: false,
  });

  const labels = report.results.map((r) => r.label);
  assertEquals(labels.includes("database checks"), true);
  assertEquals(
    report.results.find((r) => r.label === "database checks")?.ok,
    false,
  );
  assertEquals(
    report.results.some((r) =>
      r.label === "BDPM flat-file parser (fixture dir)" && r.ok
    ),
    true,
  );
  assertEquals(
    report.results.some((r) =>
      r.label.startsWith("CLI script present:") && r.ok
    ),
    true,
  );
  assertEquals(
    report.results.some((r) => r.label === "fixture import parse-only path" && r.ok),
    true,
  );
});

Deno.test({
  name: "stack check schema probes pass with mock query",
  ...testOpts,
}, async () => {
  const query = async (sql: string, _params?: unknown[]) => {
    if (sql.includes("information_schema")) {
      return { rows: [{ ok: 1 }], rowCount: 1 };
    }
    if (sql.includes("COUNT(*)")) {
      return { rows: [{ total: "0" }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  };

  const report = await runMedicationIntelligenceStackChecks({
    repoRoot: resolveMedicationIntelligenceRepoRoot(),
    query: query as never,
    exerciseDryRunImport: false,
    exerciseRollbackDryRun: false,
    probeHapi: false,
  });

  assertEquals(
    report.results.find((r) => r.label === "migration_097 — medication_import_batches")
      ?.ok,
    true,
  );
  assertEquals(report.failures, 0);
});
