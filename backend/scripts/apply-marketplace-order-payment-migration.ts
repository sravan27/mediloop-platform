/**
 * Apply migration_140 (marketplace order payment columns).
 *
 *   TEST_DATABASE_URL='…' deno run -A scripts/apply-marketplace-order-payment-migration.ts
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
  "migration_140_marketplace_order_payment.sql",
);

const exists = await postgresService.query(
  `SELECT 1 FROM information_schema.columns
   WHERE table_schema = 'marketplace'
     AND table_name = 'orders'
     AND column_name = 'stripe_checkout_session_id'
   LIMIT 1`,
);
if (exists.rows.length > 0) {
  console.log("migration_140 already applied.");
  Deno.exit(0);
}

const sql = await Deno.readTextFile(path);
console.log("Applying migration_140_marketplace_order_payment.sql...");
await postgresService.query(sql);
console.log("Done.");
