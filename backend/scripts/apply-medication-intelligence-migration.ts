/**
 * Apply medication intelligence migration 097 only.
 *
 *   deno run --allow-env --allow-read --allow-net backend/scripts/apply-medication-intelligence-migration.ts
 */
import { join } from "jsr:@std/path/join";
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { postgresService } from "../shared/services/postgresService.ts";

await loadEnvironment();

const conn = Deno.env.get("TEST_DATABASE_URL") ?? Deno.env.get("DATABASE_URL") ?? "";
if (!conn) {
  console.error("Set TEST_DATABASE_URL or DATABASE_URL.");
  Deno.exit(1);
}

const migrationsDir = join(Deno.cwd(), "backend", "migrations");
const name = "migration_097_medication_intelligence_foundation.sql";
const path = join(migrationsDir, name);
const sql = await Deno.readTextFile(path);
console.log(`Applying ${name}...`);
await postgresService.query(sql);
console.log("Applied medication intelligence foundation migration (097).");
