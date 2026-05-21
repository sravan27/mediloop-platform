/** Apply migration 101 (pharmacy_marketplace_listings) on dev DB. */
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
  "migration_101_pharmacy_marketplace_listings.sql",
);
console.log("Applying migration_101_pharmacy_marketplace_listings.sql...");
await postgresService.query(await Deno.readTextFile(path));
console.log("OK");
