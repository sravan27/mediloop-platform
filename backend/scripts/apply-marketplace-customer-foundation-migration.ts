/**
 * Apply migration_135 (marketplace schema + customer_profiles + consent_preferences).
 *
 *   MEDILOOP_IGNORE_TEST_DATABASE_URL=1 deno run -A scripts/apply-marketplace-customer-foundation-migration.ts
 */
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { postgresService } from "../shared/services/postgresService.ts";

await loadEnvironment();

/** Prefer explicit test URL when applying on CI / disposable Neon. */
const databaseUrl = Deno.env.get("TEST_DATABASE_URL")?.trim() ||
  Deno.env.get("DATABASE_URL")?.trim();
if (!databaseUrl) {
  console.error("Set TEST_DATABASE_URL or DATABASE_URL before running this script.");
  Deno.exit(1);
}
Deno.env.set("DATABASE_URL", databaseUrl);
Deno.env.set("MEDILOOP_IGNORE_TEST_DATABASE_URL", "1");

const scriptDir = dirname(fromFileUrl(import.meta.url));
const path = join(
  scriptDir,
  "..",
  "migrations",
  "migration_135_marketplace_customer_foundation.sql",
);

const exists = await postgresService.query(
  `SELECT 1
     FROM information_schema.tables
    WHERE table_schema = 'marketplace'
      AND table_name = 'customer_profiles'
    LIMIT 1`,
);
if (exists.rows.length > 0) {
  console.log(
    "marketplace.customer_profiles already exists — nothing to do.",
  );
  Deno.exit(0);
}

const sql = await Deno.readTextFile(path);
console.log("Applying migration_135_marketplace_customer_foundation.sql...");
await postgresService.query(sql);

const after = await postgresService.query(
  `SELECT table_name
     FROM information_schema.tables
    WHERE table_schema = 'marketplace'
      AND table_name IN ('customer_profiles', 'consent_preferences')
    ORDER BY table_name`,
);
console.log(
  "Done. Tables:",
  after.rows.map((r) => `marketplace.${(r as { table_name: string }).table_name}`).join(", ") ||
    "(none — check errors above)",
);
