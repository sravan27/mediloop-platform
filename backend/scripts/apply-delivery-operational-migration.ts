/**
 * Apply migration 107 (delivery operational workspace foundation).
 *
 *   deno run -A backend/scripts/apply-delivery-operational-migration.ts
 */

import { loadConfig } from "../shared/config/env.ts";
import { postgresService } from "../shared/services/postgresService.ts";

const MIGRATION_PATH = new URL(
  "../migrations/migration_107_delivery_operational_foundation.sql",
  import.meta.url,
);

await loadConfig();
const sql = await Deno.readTextFile(MIGRATION_PATH);
console.log("Applying migration_107_delivery_operational_foundation.sql …");
await postgresService.query(sql);
console.log("Done.");
