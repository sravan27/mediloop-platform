/**
 * Apply migration_128 (auth.users.allow_third_party_ocr) on the dev database.
 *
 *   MEDILOOP_IGNORE_TEST_DATABASE_URL=1 deno run -A scripts/apply-auth-users-third-party-ocr-preference-migration.ts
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
  "migration_128_auth_users_allow_third_party_ocr.sql",
);

const before = await postgresService.query(
  `SELECT column_name
     FROM information_schema.columns
    WHERE table_schema = 'auth'
      AND table_name = 'users'
      AND column_name = 'allow_third_party_ocr'`,
);
if (before.rows.length > 0) {
  console.log("auth.users.allow_third_party_ocr already exists — nothing to do.");
  Deno.exit(0);
}

const sql = await Deno.readTextFile(path);
console.log("Applying migration_128_auth_users_allow_third_party_ocr.sql...");
await postgresService.query(sql);

const after = await postgresService.query(
  `SELECT column_name
     FROM information_schema.columns
    WHERE table_schema = 'auth'
      AND table_name = 'users'
      AND column_name = 'allow_third_party_ocr'`,
);
console.log(
  "Done. Column:",
  after.rows.length > 0 ? "auth.users.allow_third_party_ocr" : "(missing — check errors above)",
);
