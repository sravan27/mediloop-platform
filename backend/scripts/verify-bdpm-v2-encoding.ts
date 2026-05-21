/**
 * Post-import encoding/search verification (local dev DB).
 * Usage: MEDILOOP_IGNORE_TEST_DATABASE_URL=1 deno run -A backend/scripts/verify-bdpm-v2-encoding.ts
 */
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { loadConfig, config } from "../shared/config/env.ts";
import { Client } from "https://deno.land/x/postgres@v0.19.3/mod.ts";

await loadEnvironment();
Deno.env.set("MEDILOOP_IGNORE_TEST_DATABASE_URL", "1");
await loadConfig();

const host = new URL(config.DATABASE_URL).hostname;
console.log(`DB host: ${host}\n`);

const client = new Client(config.DATABASE_URL);
await client.connect();

const ext = await client.queryObject<{ unaccent: boolean; trgm: boolean }>(
  `SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'unaccent') AS unaccent,
          EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') AS trgm`,
);
console.log("Extensions:", ext.rows[0]);

const batch = await client.queryObject<{
  id: string;
  source_version: string;
  stats: Record<string, unknown>;
}>(
  `SELECT id::text, source_version, stats
     FROM medication_import_batches
    WHERE source_version = 'bdpm-2026-05-28-v2'
    ORDER BY started_at DESC LIMIT 1`,
);
console.log("\nLatest v2 batch:", batch.rows[0]?.id, batch.rows[0]?.stats);

const comprime = await client.queryObject<{ n: number }>(
  `SELECT COUNT(*)::int AS n FROM medication_catalog
    WHERE source_system = 'BDPM' AND is_active
      AND (name::text LIKE '%comprimé%' OR active_substance ILIKE '%é%')`,
);
const mojibake = await client.queryObject<{ n: number }>(
  `SELECT COUNT(*)::int AS n FROM medication_catalog
    WHERE source_system = 'BDPM' AND is_active
      AND (name::text LIKE '%comprim%' AND name::text NOT LIKE '%comprimé%')`,
);
console.log("\nRows with comprimé:", comprime.rows[0]?.n);
console.log("Rows with broken comprim (no é):", mojibake.rows[0]?.n);

async function searchCount(term: string): Promise<number> {
  const folded = term.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const hasUnaccent = ext.rows[0]?.unaccent === true;
  const r = hasUnaccent
    ? await client.queryObject<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM medication_catalog
        WHERE source_system = 'BDPM' AND is_active AND (
          name ILIKE $1 OR normalized_display_name ILIKE $1 OR code ILIKE $1
          OR active_substance ILIKE $1 OR brand_name ILIKE $1
          OR unaccent(lower(COALESCE(name::text, ''))) ILIKE $2
          OR unaccent(lower(COALESCE(active_substance, ''))) ILIKE $2
        )`,
      [`%${term}%`, `%${folded}%`],
    )
    : await client.queryObject<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM medication_catalog
        WHERE source_system = 'BDPM' AND is_active AND (
          name ILIKE $1 OR normalized_display_name ILIKE $1 OR code ILIKE $1
          OR active_substance ILIKE $1 OR brand_name ILIKE $1
        )`,
      [`%${term}%`],
    );
  return r.rows[0]?.n ?? 0;
}

for (const term of ["paracetamol", "paracétamol", "morphine", "MORPHINE"]) {
  console.log(`Search "${term}": ${await searchCount(term)} rows`);
}

const sample = await client.queryObject<{ code: string; name: string; substance: string | null }>(
  `SELECT code, left(name::text, 60) AS name, active_substance AS substance
     FROM medication_catalog
    WHERE source_system = 'BDPM' AND is_active
      AND active_substance ILIKE '%PARACETAMOL%'
    LIMIT 3`,
);
console.log("\nPARACETAMOL sample:");
console.table(sample.rows);

const outbox = await client.queryObject<{ n: number }>(
  `SELECT COUNT(*)::int AS n FROM domain_event_outbox
    WHERE event_type LIKE 'medication.catalog.%'
      AND created_at > now() - interval '2 hours'`,
);
console.log("\nOutbox medication.catalog.* (last 2h):", outbox.rows[0]?.n);

await client.end();
