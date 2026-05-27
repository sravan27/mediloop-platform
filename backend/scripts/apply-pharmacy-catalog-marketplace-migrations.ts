/**
 * Apply migrations 101 + 102 for pharmacy catalog / marketplace (dev DB).
 *
 *   101 — pharmacy_marketplace_listings
 *   102 — medication_catalog marketplace profile (is_otc, is_parapharmacy, …)
 *
 * Uses DATABASE_URL from .env.development / Vault — not TEST_DATABASE_URL.
 *
 *   cd backend && deno run -A scripts/apply-pharmacy-catalog-marketplace-migrations.ts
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

const migrations = [
  "migration_101_pharmacy_marketplace_listings.sql",
  "migration_102_medication_catalog_marketplace_profile.sql",
  "migration_113_pharmacy_marketplace_listing_lifecycle.sql",
];

for (const file of migrations) {
  const path = join(Deno.cwd(), "migrations", file);
  console.log(`Applying ${file}...`);
  await postgresService.query(await Deno.readTextFile(path));
  console.log(`OK — ${file}`);
}

console.log("All catalog/marketplace migrations applied (idempotent).");
