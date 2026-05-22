/**
 * Apply migration 104 (recurring_prescription_plans reminder dedupe columns) on dev DB.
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
  "migration_104_recurring_plan_reminder_dedupe.sql",
);
console.log("Applying migration_104_recurring_plan_reminder_dedupe.sql...");
await postgresService.query(await Deno.readTextFile(path));
console.log("OK — migration 104 applied (idempotent).");
