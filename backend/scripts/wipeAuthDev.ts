/**
 * Dev-only auth schema wipe.
 *
 * When you `TRUNCATE` everything in `public.*` to free Neon space, the auth
 * schema (which is what enhancedJwtService trusts to verify a JWT) survives.
 * That leaves stale tokens in browsers that were last used as the OLD doctor /
 * pharmacist session — they can keep navigating after the public schema has
 * been re-seeded under different identities (this is exactly the
 * STALE_TOKEN_CLAIM_MISMATCH path the JWT cross-check now logs server-side,
 * but the cleanest fix is to throw away the stale rows altogether).
 *
 * Hard guards:
 *  1. Refuses to run when NODE_ENV === "production".
 *  2. Refuses unless `--yes` (or env var WIPE_AUTH_DEV_CONFIRM=1) is passed,
 *     so you cannot wipe accidentally from a stale shell history.
 *  3. Refuses when the resolved database URL points at a host that looks like
 *     a production deployment, unless `--force` is also set.
 *
 * Usage from repo root:
 *   deno task wipe-auth-dev           # interactive — prints plan, exits without changes
 *   deno task wipe-auth-dev -- --yes  # actually truncates the auth tables
 */

import { Client } from "https://deno.land/x/postgres@v0.19.3/mod.ts";
import { loadEnvironment } from "../shared/config/envLoader.ts";

await loadEnvironment();

const args = new Set(Deno.args);
const dryRun = !args.has("--yes") && Deno.env.get("WIPE_AUTH_DEV_CONFIRM") !== "1";
const force = args.has("--force");
const nodeEnv = (Deno.env.get("NODE_ENV") || "development").toLowerCase();

if (nodeEnv === "production") {
  console.error("[wipe-auth-dev] Refusing to run with NODE_ENV=production.");
  Deno.exit(2);
}

const conn =
  Deno.env.get("TEST_DATABASE_URL") ?? Deno.env.get("DATABASE_URL") ?? "";

if (!conn) {
  console.error(
    "[wipe-auth-dev] Set TEST_DATABASE_URL or DATABASE_URL before running.",
  );
  Deno.exit(2);
}

// Cheap heuristic: bail if the URL hostname looks production-y. Override with
// `--force` if you really mean it (e.g. a staging Neon branch named "prod").
const PROD_HOST_HINTS = ["prod", "production", "live"];
let hostnameForLogging = "(unknown)";
try {
  const u = new URL(conn);
  hostnameForLogging = u.hostname;
  const lc = u.hostname.toLowerCase();
  if (PROD_HOST_HINTS.some((h) => lc.includes(h)) && !force) {
    console.error(
      `[wipe-auth-dev] Refusing: database hostname looks production-y (${u.hostname}). Pass --force if you are absolutely sure.`,
    );
    Deno.exit(2);
  }
} catch {
  // Not a parseable URL — the postgres driver will fail later with a clearer
  // error. Don't block here.
}

// Order matters: child rows first (sessions / blacklist / audit log), THEN
// auth.users with CASCADE to clean up anything we missed (public.profiles,
// user_tenants, etc., assuming FKs to auth.users(id) ON DELETE CASCADE).
//
// Each entry is `(qualified_table, exists_check)`. Tables that don't exist
// in the target DB (e.g. early-stage local schemas without security_audit_log)
// are silently skipped instead of erroring out the whole run.
const TARGET_TABLES = [
  "auth.jwt_blacklist",
  "auth.jwt_sessions",
  "auth.security_audit_log",
  "auth.password_reset_tokens",
  "auth.email_verification_tokens",
  "auth.users",
] as const;

const client = new Client(conn);
await client.connect();

console.log(
  `[wipe-auth-dev] Connected to ${hostnameForLogging} (NODE_ENV=${nodeEnv}, dryRun=${dryRun}, force=${force})`,
);

// Print a row-count plan first so the user sees what's about to vanish.
const plan: { table: string; exists: boolean; rows: number | null }[] = [];
for (const table of TARGET_TABLES) {
  const [schema, name] = table.split(".");
  const existsResult = await client.queryObject<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = $1 AND table_name = $2
     ) AS exists`,
    [schema, name],
  );
  const exists = Boolean(existsResult.rows[0]?.exists);
  let rows: number | null = null;
  if (exists) {
    const countResult = await client.queryObject<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM ${table}`,
    );
    rows = Number(countResult.rows[0]?.count ?? 0);
  }
  plan.push({ table, exists, rows });
}

console.log("\n[wipe-auth-dev] Plan:");
for (const p of plan) {
  if (!p.exists) {
    console.log(`  - ${p.table}: (not present, skipped)`);
  } else {
    console.log(`  - ${p.table}: ${p.rows} rows will be TRUNCATEd`);
  }
}

if (dryRun) {
  console.log(
    "\n[wipe-auth-dev] Dry run only. No tables were modified. Re-run with `--yes` to actually wipe.",
  );
  await client.end();
  Deno.exit(0);
}

// One TRUNCATE per existing table, with CASCADE so FKs from public.* don't
// block the wipe. Wrapped in a transaction so partial failures roll back.
const present = plan.filter((p) => p.exists).map((p) => p.table);
if (present.length === 0) {
  console.log("[wipe-auth-dev] No matching auth tables found — nothing to do.");
  await client.end();
  Deno.exit(0);
}

console.log(`\n[wipe-auth-dev] Truncating ${present.length} table(s)...`);
try {
  await client.queryArray("BEGIN");
  await client.queryArray(
    `TRUNCATE TABLE ${present.join(", ")} RESTART IDENTITY CASCADE`,
  );
  await client.queryArray("COMMIT");
  console.log("[wipe-auth-dev] Done. All listed tables truncated.");
} catch (err) {
  await client.queryArray("ROLLBACK").catch(() => {});
  console.error(
    "[wipe-auth-dev] Failed:",
    err instanceof Error ? err.message : String(err),
  );
  await client.end();
  Deno.exit(1);
}

await client.end();
