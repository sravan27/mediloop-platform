/**
 * Apply migration_013_push_tokens.sql (creates `public.user_push_tokens`).
 *
 * Run from repo root:
 *   MEDILOOP_IGNORE_TEST_DATABASE_URL=1 deno run -A backend/scripts/apply-push-tokens-migration.ts
 *
 * This is a one-off helper for local dev when the DB is missing push-token tables.
 */
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { postgresService } from "../shared/services/postgresService.ts";

await loadEnvironment();

const scriptDir = dirname(fromFileUrl(import.meta.url));
const migrationPath = join(
  scriptDir,
  "..",
  "migrations",
  "migration_013_push_tokens.sql",
);

// If the table already exists, we can safely no-op.
const before = await postgresService.query(
  `SELECT to_regclass('public.user_push_tokens') AS t`,
);
if (before.rows[0]?.t) {
  console.log("user_push_tokens already exists — nothing to do.");
  Deno.exit(0);
}

console.log("Applying migration_013_push_tokens.sql...");
const sql = await Deno.readTextFile(migrationPath);
await postgresService.query(sql);

const after = await postgresService.query(
  `SELECT to_regclass('public.user_push_tokens') AS t`,
);
console.log(
  "Done. Table:",
  after.rows[0]?.t ?? "(missing — check errors above)",
);

