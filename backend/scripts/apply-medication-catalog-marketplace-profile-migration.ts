/**
 * Apply migration 102 (medication_catalog marketplace profile) on dev DB.
 * Uses DATABASE_URL_DEV / Vault — not TEST_DATABASE_URL.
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
  "migration_102_medication_catalog_marketplace_profile.sql",
);
console.log(
  "Applying migration_102_medication_catalog_marketplace_profile.sql...",
);
await postgresService.query(await Deno.readTextFile(path));
console.log("OK — migration 102 applied (idempotent).");
