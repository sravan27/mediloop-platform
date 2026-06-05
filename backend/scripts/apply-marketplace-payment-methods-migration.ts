/**
 * Apply migration_151 (marketplace saved payment methods).
 *
 *   TEST_DATABASE_URL='…' deno run -A scripts/apply-marketplace-payment-methods-migration.ts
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
  "migration_151_marketplace_customer_payment_methods.sql",
);

const exists = await postgresService.query(
  `SELECT 1 FROM information_schema.tables
   WHERE table_schema = 'marketplace' AND table_name = 'customer_payment_methods' LIMIT 1`,
);
if (exists.rows.length > 0) {
  console.log("migration_151 already applied.");
  Deno.exit(0);
}

const sql = await Deno.readTextFile(path);
console.log("Applying migration_151_marketplace_customer_payment_methods.sql...");
await postgresService.query(sql);
console.log("Done.");
