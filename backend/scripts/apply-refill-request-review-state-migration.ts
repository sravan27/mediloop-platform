/**
 * Apply migration 105 (refill_requests review workflow columns) on dev DB.
 *
 *   deno run -A backend/scripts/apply-refill-request-review-state-migration.ts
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
  "migration_105_refill_request_review_state.sql",
);
console.log("Applying migration_105_refill_request_review_state.sql...");
await postgresService.query(await Deno.readTextFile(path));
console.log("OK — migration 105 applied (idempotent).");
