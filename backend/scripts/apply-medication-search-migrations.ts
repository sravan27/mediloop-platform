/** Apply migrations 099 + 100 on API dev DB (MEDILOOP_IGNORE_TEST_DATABASE_URL=1). */
import { join } from "jsr:@std/path/join";
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { loadConfig } from "../shared/config/env.ts";
import { postgresService } from "../shared/services/postgresService.ts";

await loadEnvironment();
Deno.env.set("MEDILOOP_IGNORE_TEST_DATABASE_URL", "1");
await loadConfig();

const dir = join(Deno.cwd(), "backend", "migrations");
for (const name of [
  "migration_099_medication_catalog_search_ops.sql",
  "migration_100_medication_catalog_unaccent_search.sql",
]) {
  console.log(`Applying ${name}...`);
  await postgresService.query(await Deno.readTextFile(join(dir, name)));
  console.log("  OK");
}
