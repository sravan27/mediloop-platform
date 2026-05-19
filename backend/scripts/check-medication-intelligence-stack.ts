/**
 * Medication Intelligence Phase 2 — operational smoke checks (read-only / dry-run).
 *
 *   deno run --allow-env --allow-read --allow-net backend/scripts/check-medication-intelligence-stack.ts
 *
 * Optional:
 *   --probe-hapi     Fetch HAPI /metadata when FHIR_ENABLED=true
 *   --skip-db        Skip database checks (parse-only + static assets)
 *
 * Does NOT run import --apply or rollback --apply.
 */
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { postgresService } from "../shared/services/postgresService.ts";
import {
  formatStackCheckReport,
  resolveMedicationIntelligenceRepoRoot,
  runMedicationIntelligenceStackChecks,
} from "../modules/medication/services/medicationIntelligenceStackCheck.ts";

const skipDb = Deno.args.includes("--skip-db");
const probeHapi = Deno.args.includes("--probe-hapi");

if (!skipDb) {
  await loadEnvironment();
  const conn = Deno.env.get("TEST_DATABASE_URL") ??
    Deno.env.get("DATABASE_URL") ?? "";
  if (!conn) {
    console.error("Set TEST_DATABASE_URL or DATABASE_URL (or pass --skip-db).");
    Deno.exit(1);
  }
}

console.log("\nMedication Intelligence stack smoke check\n");

const report = await runMedicationIntelligenceStackChecks({
  repoRoot: resolveMedicationIntelligenceRepoRoot(),
  query: skipDb ? undefined : postgresService.query.bind(postgresService),
  probeHapi,
  exerciseDryRunImport: !skipDb,
  exerciseRollbackDryRun: !skipDb,
});

console.log(formatStackCheckReport(report));

if (report.failures > 0) {
  console.error(`\n${report.failures} check(s) failed.`);
  Deno.exit(1);
}

console.log("\nAll automated checks passed.");
console.log(
  "See docs/operations/medication-import-runbook.md for operator procedures.",
);
Deno.exit(0);
