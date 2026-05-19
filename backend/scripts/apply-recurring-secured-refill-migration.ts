/**
 * Apply recurring secured refill migration 096 (requires secured 094–095).
 *
 *   deno run --allow-env --allow-read --allow-net backend/scripts/apply-recurring-secured-refill-migration.ts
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
const name = "migration_096_recurring_secured_refill.sql";
const path = join(migrationsDir, name);
const sql = await Deno.readTextFile(path);
console.log(`Applying ${name}...`);
await postgresService.query(sql);
console.log("Applied recurring secured refill migration (096).");
