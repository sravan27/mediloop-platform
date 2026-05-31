/**
 * Apply migration_125 (prescription doctor attestation tables).
 *
 *   cd backend && deno run -A scripts/apply-prescription-doctor-attestation-migration.ts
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
      `SELECT to_regclass('public.prescription_doctor_attestations') AS t`,
    );
    if (before.rows[0]?.t) {
      console.log("prescription_doctor_attestations already exists — skip.");
      return;
    }

    const scriptDir = dirname(fromFileUrl(import.meta.url));
    const migrationPath = join(
      scriptDir,
      "..",
      "migrations",
      "migration_125_prescription_doctor_attestations.sql",
    );
    const sql = await Deno.readTextFile(migrationPath);
    console.log("Applying migration_125_prescription_doctor_attestations.sql...");
    try {
      await client.queryObject(sql);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes("prescription_documents") && message.includes("does not exist")) {
        console.log("prescription_documents missing on this branch — skip.");
        return;
      }
      throw err;
    }

    const after = await client.queryObject<{ t: string | null }>(
      `SELECT to_regclass('public.prescription_doctor_attestations') AS t`,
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
