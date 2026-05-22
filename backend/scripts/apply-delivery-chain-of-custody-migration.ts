/**
 * Apply migration 108 (delivery chain-of-custody foundation).
 *
 *   deno run -A backend/scripts/apply-delivery-chain-of-custody-migration.ts
 */

import { loadConfig } from "../shared/config/env.ts";
import { postgresService } from "../shared/services/postgresService.ts";

const MIGRATION_PATH = new URL(
  "../migrations/migration_108_delivery_chain_of_custody_foundation.sql",
  import.meta.url,
);

await loadConfig();
const sql = await Deno.readTextFile(MIGRATION_PATH);
console.log("Applying migration_108_delivery_chain_of_custody_foundation.sql …");
await postgresService.query(sql);
console.log("Done.");
