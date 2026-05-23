/**
 * Apply migration_110_delivery_location_updates.sql
 */

import { initScriptDatabaseTarget } from "./lib/scriptDatabaseTarget.ts";
import { postgresService } from "../shared/services/postgresService.ts";

const SQL = await Deno.readTextFile(
  new URL(
    "../migrations/migration_110_delivery_location_updates.sql",
    import.meta.url,
  ),
);

await initScriptDatabaseTarget();
await postgresService.query(SQL);
console.log("✅ migration_110_delivery_location_updates applied");
