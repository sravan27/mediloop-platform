/**
 * One-shot diagnostic: TCP-probe + psql-style connect against both Neon
 * endpoints we care about (DATABASE_URL_DEV and TEST_DATABASE_URL). Helpful
 * when the dev API hangs on `Connecting to Neon PostgreSQL database...` — we
 * want to know whether the host is unreachable, the SSL handshake fails, or
 * the credentials / database name is the problem.
 *
 * Usage:
 *   deno run --allow-net --allow-env --allow-read backend/scripts/probeNeon.ts
 */

import { Client } from "https://deno.land/x/postgres@v0.19.3/mod.ts";
import { loadEnvironment } from "../shared/config/envLoader.ts";

await loadEnvironment();

// TCP-only probes that don't require any credentials. Hostnames pulled from
// the dev API startup log so this script works even when Vault is offline /
// unauthenticated and DATABASE_URL_DEV is therefore not in process env.
const TCP_ONLY_HOSTS: { label: string; host: string; port: number }[] = [
  {
    label: "dev API runtime (DATABASE_URL_DEV)",
    host: "ep-lively-thunder-a9vxzytc-pooler.gwc.azure.neon.tech",
    port: 5432,
  },
  {
    label: "tests + wipe-auth-dev (TEST_DATABASE_URL)",
    host: "ep-icy-river-a9ei4ok0-pooler.gwc.azure.neon.tech",
    port: 5432,
  },
  {
    label: "production (DATABASE_URL_PROD)",
    host: "ep-small-base-a900n0vb-pooler.gwc.azure.neon.tech",
    port: 5432,
  },
];

// Full pg-connect probes — only run for env vars that ARE set in the current
// process (so we won't try to use prod creds unless the operator ran this
// inside a shell that already has them).
const PG_TARGETS: { label: string; envVar: string }[] = [
  { label: "dev API runtime", envVar: "DATABASE_URL_DEV" },
  { label: "tests + wipe-auth-dev", envVar: "TEST_DATABASE_URL" },
  { label: "DATABASE_URL fallback", envVar: "DATABASE_URL" },
];

async function tcpProbe(host: string, port: number, timeoutMs = 8_000) {
  const start = performance.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    // Deno.connect doesn't accept AbortSignal; wrap in race.
    const conn = await Promise.race([
      Deno.connect({ hostname: host, port }),
      new Promise<never>((_, rej) => {
        ctrl.signal.addEventListener("abort", () =>
          rej(new Error(`tcp connect timed out after ${timeoutMs}ms`)),
        );
      }),
    ]);
    const elapsed = Math.round(performance.now() - start);
    conn.close();
    return { ok: true as const, elapsed };
  } catch (err) {
    const elapsed = Math.round(performance.now() - start);
    return {
      ok: false as const,
      elapsed,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function pgProbe(connString: string, timeoutMs = 12_000) {
  const start = performance.now();
  const client = new Client(connString);
  try {
    const connected = Promise.race([
      client.connect(),
      new Promise<never>((_, rej) =>
        setTimeout(
          () => rej(new Error(`pg connect timed out after ${timeoutMs}ms`)),
          timeoutMs,
        ),
      ),
    ]);
    await connected;
    const r = await client.queryObject<{ now: string }>(
      "SELECT NOW()::text AS now",
    );
    const elapsed = Math.round(performance.now() - start);
    await client.end();
    return { ok: true as const, elapsed, now: r.rows[0]?.now ?? null };
  } catch (err) {
    const elapsed = Math.round(performance.now() - start);
    try {
      await client.end();
    } catch {
      /* ignore */
    }
    return {
      ok: false as const,
      elapsed,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

console.log("=== TCP reachability (no credentials needed) ===");
for (const t of TCP_ONLY_HOSTS) {
  console.log(`\n[probe] ${t.label}`);
  console.log(`  host: ${t.host}:${t.port}`);
  const tcp = await tcpProbe(t.host, t.port);
  if (tcp.ok) {
    console.log(`  [tcp]  OK in ${tcp.elapsed}ms`);
  } else {
    console.log(`  [tcp]  FAIL after ${tcp.elapsed}ms: ${tcp.error}`);
  }
}

console.log("\n=== Full Postgres connect (only for env vars set in this shell) ===");
let anyTried = false;
for (const t of PG_TARGETS) {
  const url = Deno.env.get(t.envVar);
  if (!url) continue;
  anyTried = true;
  let host = "(unparseable)";
  let port = 5432;
  try {
    const u = new URL(url);
    host = u.hostname;
    port = Number(u.port || 5432);
  } catch {
    console.log(`\n[probe] ${t.label} (${t.envVar}): URL did not parse; skipping`);
    continue;
  }
  console.log(`\n[probe] ${t.label} (${t.envVar})`);
  console.log(`  host: ${host}:${port}`);
  const pg = await pgProbe(url);
  if (pg.ok) {
    console.log(`  [pg]   OK in ${pg.elapsed}ms (NOW = ${pg.now})`);
  } else {
    console.log(`  [pg]   FAIL after ${pg.elapsed}ms: ${pg.error}`);
  }
}
if (!anyTried) {
  console.log(
    "  (none of DATABASE_URL_DEV / TEST_DATABASE_URL / DATABASE_URL are in this shell — pg-level probe skipped)",
  );
}

console.log("\n[probe] done.");
