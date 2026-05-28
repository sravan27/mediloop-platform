/**
 * Apply migration_077 (auth.users.preferred_pharmacy_tenant_id + inbox routing).
 *
 *   MEDILOOP_IGNORE_TEST_DATABASE_URL=1 deno run -A scripts/apply-preferred-pharmacy-migration.ts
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
  "migration_077_pharmacy_inbox_routing.sql",
);

const before = await postgresService.query(
  `SELECT column_name
     FROM information_schema.columns
    WHERE table_schema = 'auth'
      AND table_name = 'users'
      AND column_name = 'preferred_pharmacy_tenant_id'`,
);
if (before.rows.length > 0) {
  console.log("preferred_pharmacy_tenant_id already exists — nothing to do.");
  Deno.exit(0);
}

const sql = await Deno.readTextFile(path);
console.log("Applying migration_077_pharmacy_inbox_routing.sql...");
await postgresService.query(sql);

const after = await postgresService.query(
  `SELECT column_name
     FROM information_schema.columns
    WHERE table_schema = 'auth'
      AND table_name = 'users'
      AND column_name = 'preferred_pharmacy_tenant_id'`,
);
console.log(
  "Done. Column present:",
  after.rows.length > 0 ? "yes" : "no — check errors above",
);
