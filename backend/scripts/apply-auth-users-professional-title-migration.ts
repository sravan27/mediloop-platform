/**
 * Apply migration_127 (auth.users.professional_title) on the dev database.
 *
 *   MEDILOOP_IGNORE_TEST_DATABASE_URL=1 deno run -A scripts/apply-auth-users-professional-title-migration.ts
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
  "migration_127_auth_users_professional_title.sql",
);

const before = await postgresService.query(
  `SELECT column_name
     FROM information_schema.columns
    WHERE table_schema = 'auth'
      AND table_name = 'users'
      AND column_name = 'professional_title'`,
);
if (before.rows.length > 0) {
  console.log("auth.users.professional_title already exists — nothing to do.");
  Deno.exit(0);
}

const sql = await Deno.readTextFile(path);
console.log("Applying migration_127_auth_users_professional_title.sql...");
await postgresService.query(sql);

const after = await postgresService.query(
  `SELECT column_name
     FROM information_schema.columns
    WHERE table_schema = 'auth'
      AND table_name = 'users'
      AND column_name = 'professional_title'`,
);
console.log(
  "Done. Column:",
  after.rows.length > 0 ? "auth.users.professional_title" : "(missing — check errors above)",
);
