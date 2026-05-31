/**
 * Apply migration_123 (prescription document trust tables).
 *
 * Applies to the dev API database (DATABASE_URL_DEV / loadConfig) and, when
 * different, DATABASE_URL_PROD — local `start-app` sometimes hits the prod
 * Neon branch via Vault fallback (ep-small-base) where tests never ran.
 *
 *   cd backend && deno run -A scripts/apply-prescription-document-trust-migration.ts
 */
Deno.env.set("MEDILOOP_IGNORE_TEST_DATABASE_URL", "1");

const { dirname, fromFileUrl, join } = await import("jsr:@std/path");
const { loadEnvironment } = await import("../shared/config/envLoader.ts");
const { loadConfig } = await import("../shared/config/env.ts");
const { Client } = await import("https://deno.land/x/postgres@v0.19.3/mod.ts");

await loadEnvironment();
const cfg = await loadConfig();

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
  try {
    const before = await client.queryObject<{ t: string | null }>(
      `SELECT to_regclass('public.prescription_documents') AS t`,
    );
    if (before.rows[0]?.t) {
      console.log("prescription_documents already exists — skip.");
      return;
    }

    const scriptDir = dirname(fromFileUrl(import.meta.url));
    const migrationPath = join(
      scriptDir,
      "..",
      "migrations",
      "migration_123_prescription_document_trust.sql",
    );
    const sql = await Deno.readTextFile(migrationPath);
    console.log("Applying migration_123_prescription_document_trust.sql...");
    await client.queryObject(sql);

    const after = await client.queryObject<{ t: string | null }>(
      `SELECT to_regclass('public.prescription_documents') AS t`,
    );
    console.log("Done. Table:", after.rows[0]?.t ?? "(missing)");
  } finally {
    await client.end();
  }
}

const urls: { label: string; url: string }[] = [
  { label: "dev API (loadConfig)", url: cfg.DATABASE_URL },
];

const prodUrl = (Deno.env.get("DATABASE_URL_PROD") || "").trim();
if (prodUrl && prodUrl !== cfg.DATABASE_URL) {
  urls.push({ label: "DATABASE_URL_PROD (Vault fallback branch)", url: prodUrl });
}

for (const { label, url } of urls) {
  await applyToUrl(label, url);
}

console.log("\nAll targets processed.");
