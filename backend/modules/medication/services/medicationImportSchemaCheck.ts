import { postgresService } from "../../../shared/services/postgresService.ts";

export async function assertMedicationIntelligenceSchema(): Promise<void> {
  const { rows } = await postgresService.query(
    `SELECT
       EXISTS (
         SELECT 1 FROM information_schema.tables
          WHERE table_schema = 'public'
            AND table_name = 'medication_import_batches'
       ) AS has_batches,
       EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'medication_catalog'
            AND column_name = 'source_system'
       ) AS has_catalog_extensions`,
  );
  const row = rows[0] as { has_batches: boolean; has_catalog_extensions: boolean };
  if (!row?.has_batches || !row?.has_catalog_extensions) {
    throw new Error(
      "Medication intelligence schema is missing. Apply migration_097 first:\n" +
        "  deno run --allow-env --allow-read --allow-net backend/scripts/apply-medication-intelligence-migration.ts",
    );
  }
}
