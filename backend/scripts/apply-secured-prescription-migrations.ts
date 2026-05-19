/**
 * Apply secured-prescription migration 094 only.
 *
 *   deno run --allow-env --allow-read --allow-net backend/scripts/apply-secured-prescription-migrations.ts
 *
 * Uses DATABASE_URL or TEST_DATABASE_URL (no psql required).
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
const FILES = [
  "migration_094_secured_prescription_layer.sql",
] as const;

for (const name of FILES) {
  const path = join(migrationsDir, name);
  const sql = await Deno.readTextFile(path);
  console.log(`Applying ${name}...`);
  await postgresService.query(sql);
}

console.log("Applied secured prescription layer migration (094).");
