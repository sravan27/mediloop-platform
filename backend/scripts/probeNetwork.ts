/**
 * Wider network triage when probeNeon.ts says everything is unreachable.
 *
 * Tests, in order:
 *   1. DNS resolution for the dev Neon host
 *   2. TCP/443 (HTTPS) to the same Neon host  — distinguishes "port 5432
 *      blocked" from "host unreachable"
 *   3. TCP/443 to a known-good public endpoint (cloudflare.com) — confirms
 *      general internet still works
 *   4. TCP/53 to 1.1.1.1 — confirms outbound DNS is allowed
 *
 * Run:
 *   deno run --allow-net --allow-env --allow-read --allow-sys backend/scripts/probeNetwork.ts
 */

const NEON_HOST = "ep-lively-thunder-a9vxzytc-pooler.gwc.azure.neon.tech";

async function tcpProbe(host: string, port: number, timeoutMs = 6_000) {
  const start = performance.now();
  try {
    const conn = await Promise.race([
      Deno.connect({ hostname: host, port }),
      new Promise<never>((_, rej) =>
        setTimeout(
          () => rej(new Error(`timeout after ${timeoutMs}ms`)),
          timeoutMs,
        ),
      ),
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
  }
}

async function dnsLookup(host: string) {
  const start = performance.now();
  try {
    const a = await Deno.resolveDns(host, "A").catch(() => [] as string[]);
    const cname = await Deno.resolveDns(host, "CNAME").catch(
      () => [] as string[],
    );
    const elapsed = Math.round(performance.now() - start);
    return { ok: true as const, elapsed, a, cname };
  } catch (err) {
    const elapsed = Math.round(performance.now() - start);
    return {
      ok: false as const,
      elapsed,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

console.log(`[net] DNS lookup for ${NEON_HOST}`);
const dns = await dnsLookup(NEON_HOST);
if (dns.ok) {
  console.log(
    `  resolved in ${dns.elapsed}ms — A=[${dns.a.join(", ")}] CNAME=[${
      dns.cname.join(", ")
    }]`,
  );
} else {
  console.log(`  FAIL after ${dns.elapsed}ms: ${dns.error}`);
}

console.log(`\n[net] TCP/443 (HTTPS) to ${NEON_HOST}`);
const neon443 = await tcpProbe(NEON_HOST, 443);
console.log(
  neon443.ok
    ? `  OK in ${neon443.elapsed}ms`
    : `  FAIL after ${neon443.elapsed}ms: ${neon443.error}`,
);

console.log(`\n[net] TCP/5432 (Postgres) to ${NEON_HOST}`);
const neon5432 = await tcpProbe(NEON_HOST, 5432);
console.log(
  neon5432.ok
    ? `  OK in ${neon5432.elapsed}ms`
    : `  FAIL after ${neon5432.elapsed}ms: ${neon5432.error}`,
);

console.log(`\n[net] TCP/443 to cloudflare.com (general internet sanity)`);
const cf = await tcpProbe("cloudflare.com", 443);
console.log(
  cf.ok ? `  OK in ${cf.elapsed}ms` : `  FAIL after ${cf.elapsed}ms: ${cf.error}`,
);

console.log(`\n[net] TCP/53 to 1.1.1.1 (outbound DNS sanity)`);
const dnsTcp = await tcpProbe("1.1.1.1", 53);
console.log(
  dnsTcp.ok
    ? `  OK in ${dnsTcp.elapsed}ms`
    : `  FAIL after ${dnsTcp.elapsed}ms: ${dnsTcp.error}`,
);

console.log("\n[net] done.");
