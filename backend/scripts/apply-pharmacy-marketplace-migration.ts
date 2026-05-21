/**
 * Apply migration 101 (pharmacy_marketplace_listings) on dev DB.
 * For 101+102 together use apply-pharmacy-catalog-marketplace-migrations.ts
 */
Deno.env.set("MEDILOOP_IGNORE_TEST_DATABASE_URL", "1");

const { join } = await import("jsr:@std/path/join");
const { loadEnvironment } = await import("../shared/config/envLoader.ts");
const { loadConfig } = await import("../shared/config/env.ts");
const { postgresService } = await import("../shared/services/postgresService.ts");

await loadEnvironment();
const cfg = await loadConfig();

function maskDatabaseHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "(unparseable DATABASE_URL)";
  }
}

console.log(
  `Target database host: ${maskDatabaseHost(cfg.DATABASE_URL)} (${cfg.ENVIRONMENT})`,
);

const path = join(
  Deno.cwd(),
  "migrations",
  "migration_101_pharmacy_marketplace_listings.sql",
);
console.log("Applying migration_101_pharmacy_marketplace_listings.sql...");
await postgresService.query(await Deno.readTextFile(path));
console.log("OK — migration 101 applied (idempotent).");
