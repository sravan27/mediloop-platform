/**
 * Apply migration_136 (marketplace_customer role + session partition tenant).
 *
 *   TEST_DATABASE_URL='…' deno run -A scripts/apply-marketplace-customer-auth-seed-migration.ts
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
  "migration_136_marketplace_customer_auth_seed.sql",
);

const role = await postgresService.query(
  `SELECT 1 FROM public.roles WHERE name = 'marketplace_customer' LIMIT 1`,
);
if (role.rows.length > 0) {
  console.log("migration_136 already applied — marketplace_customer role exists.");
  Deno.exit(0);
}

const sql = await Deno.readTextFile(path);
console.log("Applying migration_136_marketplace_customer_auth_seed.sql...");
await postgresService.query(sql);
console.log("Done.");
