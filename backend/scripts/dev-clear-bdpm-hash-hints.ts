/**
 * Dev-only: clear lastContentHash on BDPM catalog rows so a re-import can upsert
 * after encoding fix (pre-idempotency conflict policy).
 */
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { loadConfig } from "../shared/config/env.ts";
import { postgresService } from "../shared/services/postgresService.ts";

await loadEnvironment();
Deno.env.set("MEDILOOP_IGNORE_TEST_DATABASE_URL", "1");
await loadConfig();

const { rows } = await postgresService.query(
  `UPDATE medication_catalog
      SET metadata = metadata - 'lastContentHash',
          updated_at = now()
    WHERE source_system = 'BDPM'
    RETURNING id::text`,
);
console.log(`Cleared lastContentHash on ${rows.length} BDPM catalog row(s).`);
