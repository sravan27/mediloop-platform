/**
 * Apply migration_126 (trust provider session fields on doctor attestations).
 *
 *   cd backend && deno run -A scripts/apply-prescription-trust-provider-migration.ts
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
    const before = await client.queryObject<{ c: string | null }>(
      `SELECT column_name AS c
         FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'prescription_doctor_attestations'
          AND column_name = 'external_session_id'`,
    );
    if (before.rows[0]?.c) {
      console.log("external_session_id already exists — skip.");
      return;
    }

    const scriptDir = dirname(fromFileUrl(import.meta.url));
    const migrationPath = join(
      scriptDir,
      "..",
      "migrations",
      "migration_126_prescription_trust_provider.sql",
    );
    const sql = await Deno.readTextFile(migrationPath);
    console.log("Applying migration_126_prescription_trust_provider.sql...");
    try {
      await client.queryObject(sql);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes("prescription_doctor_attestations") &&
        message.includes("does not exist")) {
        console.log("prescription_doctor_attestations missing — skip.");
        return;
      }
      throw err;
    }
    console.log("Done.");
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
