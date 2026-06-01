/**
 * Apply migration_129 (prescription_document_attested_artifacts) on the dev database.
 *
 *   cd backend && MEDILOOP_IGNORE_TEST_DATABASE_URL=1 deno run -A scripts/apply-prescription-document-attested-artifact-migration.ts
 */
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { postgresService } from "../shared/services/postgresService.ts";

await loadEnvironment();

const scriptDir = dirname(fromFileUrl(import.meta.url));
const path = join(
  scriptDir,
  "..",
  "migrations",
  "migration_129_prescription_document_attested_artifacts.sql",
);

const before = await postgresService.query(
  `SELECT to_regclass('public.prescription_document_attested_artifacts') AS t`,
);
if (before.rows[0]?.t) {
  console.log(
    "prescription_document_attested_artifacts already exists - nothing to do.",
  );
  Deno.exit(0);
}

const sql = await Deno.readTextFile(path);
console.log(
  "Applying migration_129_prescription_document_attested_artifacts.sql...",
);
await postgresService.query(sql);

const after = await postgresService.query(
  `SELECT to_regclass('public.prescription_document_attested_artifacts') AS t`,
);
console.log(
  "Done. Table:",
  after.rows[0]?.t ?? "(missing - check errors above)",
);
