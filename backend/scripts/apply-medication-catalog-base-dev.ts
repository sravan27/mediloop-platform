/**
 * Apply 058 + 097 on the same DB as local main API (IGNORE TEST_DATABASE_URL).
 */
import { join } from "jsr:@std/path/join";
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { loadConfig, config } from "../shared/config/env.ts";
import { postgresService } from "../shared/services/postgresService.ts";

await loadEnvironment();
Deno.env.set("MEDILOOP_IGNORE_TEST_DATABASE_URL", "1");
await loadConfig();

const host = (() => {
  try {
    return new URL(config.DATABASE_URL).hostname;
  } catch {
    return "?";
  }
})();
console.log(`Target DB host: ${host}`);

for (const name of [
  "migration_058_medication_catalog.sql",
  "migration_097_medication_intelligence_foundation.sql",
]) {
  const path = join(Deno.cwd(), "backend", "migrations", name);
  console.log(`Applying ${name}...`);
  const sql = await Deno.readTextFile(path);
  await postgresService.query(sql);
  console.log(`  OK`);
}

console.log("Done.");
