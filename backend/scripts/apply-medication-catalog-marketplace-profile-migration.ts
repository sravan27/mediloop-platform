/** Apply migration 102 (medication_catalog marketplace profile) on dev DB. */
import { join } from "jsr:@std/path/join";
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { loadConfig } from "../shared/config/env.ts";
import { postgresService } from "../shared/services/postgresService.ts";

await loadEnvironment();
Deno.env.set("MEDILOOP_IGNORE_TEST_DATABASE_URL", "1");
await loadConfig();

const path = join(
  Deno.cwd(),
  "migrations",
  "migration_102_medication_catalog_marketplace_profile.sql",
);
console.log(
  "Applying migration_102_medication_catalog_marketplace_profile.sql...",
);
await postgresService.query(await Deno.readTextFile(path));
console.log("OK");
