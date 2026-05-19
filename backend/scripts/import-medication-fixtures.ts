/**
 * Import medication fixtures (BDPM / EMA) — no network calls.
 *
 *   # Parse fixtures only (no DB, no Vault)
 *   deno run --allow-read --allow-env backend/scripts/import-medication-fixtures.ts -- --source=BDPM --parse-only
 *
 *   # Dry-run against DB (writes import batch audit row, does not upsert catalog)
 *   deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- --source=BDPM --dry-run
 *
 *   # Apply to catalog (requires migration_097)
 *   deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- --source=BDPM --apply
 */
import { loadEnvironment } from "../shared/config/envLoader.ts";
import type { MedicationDataSourceAdapter } from "../modules/medication/adapters/medicationDataSourceAdapter.ts";
import type { MedicationImportReport } from "../modules/medication/types/normalizedMedication.ts";

const args = Deno.args;
const source = args.find((a) => a.startsWith("--source="))?.split("=")[1] ??
  "BDPM";
const parseOnly = args.includes("--parse-only");
const apply = args.includes("--apply");
const dryRun = args.includes("--dry-run") || (!apply && !parseOnly);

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
): Promise<MedicationImportReport> {
  const parsed = await adapter.parseFromFixtures({});
  return {
    batchId: "parse-only-no-database",
    sourceSystem: adapter.sourceSystem,
    sourceVersion: parsed.sourceVersion,
    dryRun: true,
    stats: {
      parsed: parsed.records.length,
      inserted: parsed.records.length,
      updated: 0,
      skipped: 0,
      conflicts: 0,
      errors: 0,
    },
    conflictSourceIdentifiers: [],
    errorMessages: [],
  };
}

const adapter = await loadAdapter(source);
if (!adapter) {
  console.error(`Unknown source: ${source}. Use BDPM or EMA.`);
  Deno.exit(1);
}

if (parseOnly) {
  console.log(`Parse-only ${adapter.sourceSystem} (no database)...`);
  const report = await runParseOnly(adapter);
  console.log(JSON.stringify(report, null, 2));
  Deno.exit(0);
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

console.log(
  `Import ${adapter.sourceSystem} (dryRun=${dryRun})...`,
);

const vaultTokenSet = Boolean((Deno.env.get("VAULT_TOKEN") ?? "").trim());

try {
  const report = await medicationImportService.runImport(adapter, { dryRun });
  console.log(JSON.stringify(report, null, 2));

  const { parsed, inserted, updated, skipped, errors } = report.stats;
  if (errors > 0) {
    console.error(`\n❌ Import finished with ${errors} error(s).`);
    Deno.exit(1);
  }

  if (dryRun) {
    console.log(
      `\n✅ Dry-run OK: ${parsed} record(s) would be written (${inserted} new / ${updated} updates). No catalog changes.`,
    );
  } else if (skipped === parsed && inserted === 0 && updated === 0) {
    console.log(
      `\n✅ Apply OK (idempotent): all ${parsed} fixture(s) already in the catalog with the same content — nothing to change.`,
    );
  } else {
    console.log(
      `\n✅ Apply OK: inserted=${inserted}, updated=${updated}, skipped=${skipped}.`,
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
