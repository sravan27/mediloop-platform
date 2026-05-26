/**
 * Apply migration_076 (prescription_signed_snapshots) on the dev database.
 *
 *   MEDILOOP_IGNORE_TEST_DATABASE_URL=1 deno run -A scripts/apply-prescription-sign-migration.ts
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
  "migration_076_prescription_signed_snapshots.sql",
);

const before = await postgresService.query(
  `SELECT to_regclass('public.prescription_signed_snapshots') AS t`,
);
if (before.rows[0]?.t) {
  console.log("prescription_signed_snapshots already exists — nothing to do.");
  Deno.exit(0);
}

const sql = await Deno.readTextFile(path);
console.log("Applying migration_076_prescription_signed_snapshots.sql...");
await postgresService.query(sql);

const after = await postgresService.query(
  `SELECT to_regclass('public.prescription_signed_snapshots') AS t`,
);
console.log("Done. Table:", after.rows[0]?.t ?? "(missing — check errors above)");
