/**
 * Apply migration_111_delivery_route_estimates.sql
 */

import { initScriptDatabaseTarget } from "./lib/scriptDatabaseTarget.ts";
import { postgresService } from "../shared/services/postgresService.ts";

const SQL = await Deno.readTextFile(
  new URL(
    "../migrations/migration_111_delivery_route_estimates.sql",
    import.meta.url,
  ),
);

await initScriptDatabaseTarget();
await postgresService.query(SQL);
console.log("✅ migration_111_delivery_route_estimates applied");
