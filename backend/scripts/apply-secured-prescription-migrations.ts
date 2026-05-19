/**
 * Apply secured-prescription migration 095 (requires 094 from PR1).
 *
 *   deno run --allow-env --allow-read --allow-net backend/scripts/apply-secured-prescription-migrations.ts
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
const name = "migration_095_secured_prescription_operational.sql";
const path = join(migrationsDir, name);
const sql = await Deno.readTextFile(path);
console.log(`Applying ${name}...`);
await postgresService.query(sql);
console.log("Applied secured prescription operational migration (095).");
