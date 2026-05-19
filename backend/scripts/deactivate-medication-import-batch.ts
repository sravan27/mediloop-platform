/**
 * Roll back a medication import batch — soft-deactivate catalog rows (no DELETE).
 *
 *   # Preview (default — no DB writes)
 *   deno run --allow-env --allow-read --allow-net backend/scripts/deactivate-medication-import-batch.ts -- \
 *     --batch-id=<uuid> --reason="bad ANSM drop"
 *
 *   # Apply deactivation
 *   deno run --allow-env --allow-read --allow-net backend/scripts/deactivate-medication-import-batch.ts -- \
 *     --batch-id=<uuid> --reason="bad ANSM drop" --apply
 *
 *   # Apply and enqueue FHIR Medication mirror events (requires mirror flags)
 *   deno run --allow-env --allow-read --allow-net backend/scripts/deactivate-medication-import-batch.ts -- \
 *     --batch-id=<uuid> --reason="bad ANSM drop" --apply --emit-fhir-events=true
 */
import { loadEnvironment } from "../shared/config/envLoader.ts";

function argValue(prefix: string): string | undefined {
  const hit = Deno.args.find((a) => a.startsWith(prefix));
  if (!hit) return undefined;
  return hit.slice(prefix.length);
}

function parseEmitFhirEvents(): boolean {
  const raw = argValue("--emit-fhir-events=");
  if (raw === undefined) return false;
  return raw === "true" || raw === "1";
}

const batchId = argValue("--batch-id=");
const reason = argValue("--reason=") ?? "";
const apply = Deno.args.includes("--apply");
const dryRun = !apply;
const emitFhirEvents = parseEmitFhirEvents();

if (!batchId) {
  console.error("Missing --batch-id=<uuid>");
  Deno.exit(1);
}

await loadEnvironment();

const { assertMedicationIntelligenceSchema } = await import(
  "../modules/medication/services/medicationImportSchemaCheck.ts"
);
const {
  medicationImportBatchDeactivationService,
  formatMedicationBatchDeactivationReport,
} = await import(
  "../modules/medication/services/medicationImportBatchDeactivationService.ts"
);

try {
  await assertMedicationIntelligenceSchema();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  Deno.exit(1);
}

const report = await medicationImportBatchDeactivationService.run({
  batchId,
  reason,
  dryRun,
  apply,
  emitFhirEvents,
});

console.log(JSON.stringify(formatMedicationBatchDeactivationReport(report), null, 2));

if (report.affectedCodes.length > 0) {
  console.error("\nAffected catalog codes (preview):");
  for (const row of report.affectedCodes) {
    console.error(`  ${row.codeSystem}:${row.code} — ${row.name}`);
  }
}

if (report.warnings.length > 0) {
  console.warn("\nWarnings:");
  for (const w of report.warnings) console.warn(`  - ${w}`);
}

if (report.errors.length > 0) {
  console.error("\nErrors:");
  for (const e of report.errors) console.error(`  - ${e}`);
  Deno.exit(1);
}

if (dryRun) {
  console.error(
    `\nDry-run OK: would deactivate ${report.affectedCatalogCount} active catalog row(s). Re-run with --apply to execute.`,
  );
} else {
  console.error(
    `\nApply OK: deactivated ${report.affectedCatalogCount} catalog row(s); fhirEventsEmitted=${report.fhirEventsEmitted}.`,
  );
}

Deno.exit(0);
