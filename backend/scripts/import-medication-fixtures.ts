/**
 * Import medication fixtures (BDPM / EMA) — no network calls.
 *
 * Operational BDPM (TEST): see docs/operations/bdpm-operational-import-test.md
 *
 *   # Parse fixtures only (no DB, no Vault)
 *   deno run --allow-read --allow-env backend/scripts/import-medication-fixtures.ts -- --source=BDPM --parse-only
 *
 *   # BDPM flat files (manual ANSM directory on disk)
 *   deno run --allow-read --allow-env backend/scripts/import-medication-fixtures.ts -- \
 *     --source=BDPM --file-dir=/data/bdpm/2026-05-15 --source-version=bdpm-2026-05-15 --dry-run
 *
 *   # Apply to catalog (requires migration_097; migration_099 recommended for search)
 *   deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- \
 *     --source=BDPM --file-dir=/data/bdpm/2026-05-15 --source-version=bdpm-2026-05-15 \
 *     --apply --disable-outbox --chunk-size=500
 */
import { loadEnvironment } from "../shared/config/envLoader.ts";
import type { MedicationDataSourceAdapter } from "../modules/medication/adapters/medicationDataSourceAdapter.ts";
import type { MedicationImportReport } from "../modules/medication/types/normalizedMedication.ts";
import type { MedicationImportRunOptions } from "../modules/medication/services/medicationImportApplyOptions.ts";

function flagValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  const hit = Deno.args.find((a) => a.startsWith(prefix));
  if (!hit) return undefined;
  return hit.slice(prefix.length);
}

function flagInt(name: string): number | undefined {
  const raw = flagValue(name);
  if (raw == null || raw === "") return undefined;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : undefined;
}

function flagCsv(name: string): string[] | undefined {
  const raw = flagValue(name);
  if (raw == null || raw === "") return undefined;
  const parts = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return parts.length ? parts : undefined;
}

function parseCliOptions(): MedicationImportRunOptions & {
  source: string;
  parseOnly: boolean;
  apply: boolean;
  dryRun: boolean;
} {
  const args = Deno.args;
  const source = flagValue("source") ?? "BDPM";
  const parseOnly = args.includes("--parse-only");
  const apply = args.includes("--apply");
  const dryRun = args.includes("--dry-run") || (!apply && !parseOnly);

  const disableOutbox = args.includes("--disable-outbox") ||
    args.includes("--skip-fhir");

  return {
    source,
    parseOnly,
    apply,
    dryRun,
    fileDir: flagValue("file-dir"),
    sourceVersion: flagValue("source-version"),
    createdBy: flagValue("created-by"),
    limit: flagInt("limit"),
    cisCodes: flagCsv("cis-codes"),
    chunkSize: flagInt("chunk-size"),
    progressEvery: flagInt("progress-every"),
    disableOutbox,
    onlyActive: args.includes("--only-active"),
    resumeBatchId: flagValue("resume-batch"),
  };
}

async function loadAdapter(
  key: string,
): Promise<MedicationDataSourceAdapter | undefined> {
  const upper = key.toUpperCase();
  if (upper === "BDPM") {
    const { bdpmMedicationAdapter } = await import(
      "../modules/medication/adapters/bdpmMedicationAdapter.ts"
    );
    return bdpmMedicationAdapter;
  }
  if (upper === "EMA") {
    const { emaMedicationAdapter } = await import(
      "../modules/medication/adapters/emaMedicationAdapter.ts"
    );
    return emaMedicationAdapter;
  }
  return undefined;
}

async function runParseOnly(
  adapter: MedicationDataSourceAdapter,
  importOptions: MedicationImportRunOptions,
): Promise<MedicationImportReport> {
  const { medicationImportService } = await import(
    "../modules/medication/services/medicationImportService.ts"
  );
  return await medicationImportService.runParseOnly(adapter, importOptions);
}

const cli = parseCliOptions();
const adapter = await loadAdapter(cli.source);
if (!adapter) {
  console.error(`Unknown source: ${cli.source}. Use BDPM or EMA.`);
  Deno.exit(1);
}

if (cli.source.toUpperCase() === "EMA" && cli.fileDir) {
  console.error("EMA flat-file import is not supported. Use BDPM --file-dir.");
  Deno.exit(1);
}

const importOptions: MedicationImportRunOptions = {
  fileDir: cli.fileDir || undefined,
  sourceVersion: cli.sourceVersion || undefined,
  createdBy: cli.createdBy || undefined,
  limit: cli.limit,
  cisCodes: cli.cisCodes,
  chunkSize: cli.chunkSize,
  progressEvery: cli.progressEvery,
  disableOutbox: cli.disableOutbox,
  onlyActive: cli.onlyActive,
  resumeBatchId: cli.resumeBatchId,
  dryRun: cli.dryRun,
};

if (cli.parseOnly) {
  console.log(`Parse-only ${adapter.sourceSystem} (no database)...`);
  const report = await runParseOnly(adapter, importOptions);
  const { formatMedicationImportCliReport } = await import(
    "../modules/medication/services/medicationImportReporting.ts"
  );
  console.log(JSON.stringify(formatMedicationImportCliReport(report), null, 2));
  if (report.warnings?.length) {
    console.warn("\nWarnings:");
    for (const w of report.warnings) console.warn(`  - ${w}`);
  }
  Deno.exit(report.stats.errors > 0 ? 1 : 0);
}

await loadEnvironment();

const { assertMedicationIntelligenceSchema } = await import(
  "../modules/medication/services/medicationImportSchemaCheck.ts"
);
const { medicationImportService } = await import(
  "../modules/medication/services/medicationImportService.ts"
);

try {
  await assertMedicationIntelligenceSchema();
} catch (err) {
  console.error(
    err instanceof Error ? err.message : String(err),
  );
  Deno.exit(1);
}

if (cli.disableOutbox) {
  console.log(
    "ℹ️  Outbox disabled for this run (--disable-outbox / --skip-fhir). Set MEDICATION_FHIR_MIRROR_ENABLED=false on workers.",
  );
}

console.log(
  `Import ${adapter.sourceSystem} (dryRun=${cli.dryRun}${
    importOptions.fileDir ? `, fileDir=${importOptions.fileDir}` : ""
  }${importOptions.limit != null ? `, limit=${importOptions.limit}` : ""}${
    importOptions.cisCodes?.length
      ? `, cisCodes=${importOptions.cisCodes.join(",")}`
      : ""
  }${
    importOptions.chunkSize != null ? `, chunkSize=${importOptions.chunkSize}` : ""
  }${importOptions.resumeBatchId ? `, resume=${importOptions.resumeBatchId}` : ""})...`,
);

const vaultTokenSet = Boolean((Deno.env.get("VAULT_TOKEN") ?? "").trim());

try {
  const report = await medicationImportService.runImport(adapter, importOptions);
  const { formatMedicationImportCliReport } = await import(
    "../modules/medication/services/medicationImportReporting.ts"
  );
  console.log(JSON.stringify(formatMedicationImportCliReport(report), null, 2));

  if (report.warnings?.length) {
    console.warn("\nWarnings:");
    for (const w of report.warnings) console.warn(`  - ${w}`);
  }

  const { parsed, inserted, updated, skipped, errors } = report.stats;
  if (errors > 0) {
    console.error(`\n❌ Import finished with ${errors} error(s).`);
    if (!cli.dryRun && report.batchId !== "dry-run-no-database") {
      console.error(
        `   Resume with: --resume-batch=${report.batchId} (after fixing the cause)`,
      );
    }
    Deno.exit(1);
  }

  if (cli.dryRun) {
    console.log(
      `\n✅ Dry-run OK: ${parsed} record(s) parsed; would insert=${inserted}, update=${updated}, skip=${skipped}. No database writes.`,
    );
  } else if (skipped === parsed && inserted === 0 && updated === 0) {
    console.log(
      `\n✅ Apply OK (idempotent): all ${parsed} record(s) already in the catalog with the same content — nothing to change.`,
    );
  } else {
    console.log(
      `\n✅ Apply OK: inserted=${inserted}, updated=${updated}, skipped=${skipped}. Batch ${report.batchId}`,
    );
  }

  if (!vaultTokenSet) {
    console.log(
      "ℹ️  Vault warnings above: VAULT_TOKEN was not set for this CLI run; DB used TEST_DATABASE_URL / DATABASE_URL from env files.",
    );
  }

  Deno.exit(0);
} catch (err) {
  console.error("Import failed:");
  console.error(err instanceof Error ? err.message : String(err));
  Deno.exit(1);
}
