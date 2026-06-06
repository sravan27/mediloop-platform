/**
 * Apply migration_152 (marketplace subscription off-session billing consent).
 *
 *   TEST_DATABASE_URL='…' deno run -A scripts/apply-marketplace-subscription-billing-consent-migration.ts
 */
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { postgresService } from "../shared/services/postgresService.ts";

await loadEnvironment();

const databaseUrl = Deno.env.get("TEST_DATABASE_URL")?.trim() ||
  Deno.env.get("DATABASE_URL")?.trim();
if (!databaseUrl) {
  console.error("Set TEST_DATABASE_URL or DATABASE_URL.");
  Deno.exit(1);
}
Deno.env.set("DATABASE_URL", databaseUrl);

const scriptDir = dirname(fromFileUrl(import.meta.url));
const path = join(
  scriptDir,
  "..",
  "migrations",
  "migration_152_marketplace_subscription_off_session_billing_consent.sql",
);

const exists = await postgresService.query(
  `SELECT 1 FROM information_schema.columns
   WHERE table_schema = 'marketplace'
     AND table_name = 'product_subscriptions'
     AND column_name = 'off_session_billing_enabled'
   LIMIT 1`,
);
if (exists.rows.length > 0) {
  console.log("migration_152 already applied.");
  Deno.exit(0);
}

const sql = await Deno.readTextFile(path);
console.log("Applying migration_152_marketplace_subscription_off_session_billing_consent.sql...");
await postgresService.query(sql);
console.log("Done.");
