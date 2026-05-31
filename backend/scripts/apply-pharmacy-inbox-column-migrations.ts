/**
 * Apply pharmacy inbox column migrations missing from some dev branches:
 *   - migration_078 (preparation_started_at)
 *   - migration_083 (refill_request_id)
 *
 *   cd backend && deno run -A scripts/apply-pharmacy-inbox-column-migrations.ts
 */
Deno.env.set("MEDILOOP_IGNORE_TEST_DATABASE_URL", "1");

const { dirname, fromFileUrl, join } = await import("jsr:@std/path");
const { loadEnvironment } = await import("../shared/config/envLoader.ts");
const { loadConfig } = await import("../shared/config/env.ts");
const { Client } = await import("https://deno.land/x/postgres@v0.19.3/mod.ts");

await loadEnvironment();
const cfg = await loadConfig();

const MIGRATIONS = [
  "migration_078_pharmacy_preparation_columns.sql",
  "migration_083_pharmacy_inbox_refill_request_link.sql",
] as const;

function maskHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

async function applyToUrl(label: string, databaseUrl: string): Promise<void> {
  console.log(`\n=== ${label} (${maskHost(databaseUrl)}) ===`);
  const client = new Client(databaseUrl);
  await client.connect();
  const scriptDir = dirname(fromFileUrl(import.meta.url));

  try {
    for (const file of MIGRATIONS) {
      const migrationPath = join(scriptDir, "..", "migrations", file);
      const sql = await Deno.readTextFile(migrationPath);
      console.log(`Applying ${file}...`);
      await client.queryObject(sql);
    }

    const cols = await client.queryObject<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_name = 'pharmacy_prescription_inbox'
         AND column_name IN (
           'preparation_started_at',
           'preparation_started_by_membership_id',
           'refill_request_id'
         )
       ORDER BY column_name`,
    );
    console.log(
      "Verified columns:",
      cols.rows.map((r) => r.column_name).join(", ") || "(none)",
    );
  } finally {
    await client.end();
  }
}

await applyToUrl("dev API (loadConfig)", cfg.DATABASE_URL);
console.log("\nDone.");
