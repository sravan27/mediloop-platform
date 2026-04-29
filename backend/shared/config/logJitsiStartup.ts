import { config } from "./env.ts";

function parseHostPort(publicUrl: string): { hostname: string; port: number } {
  const url = new URL(publicUrl);
  const port = url.port
    ? parseInt(url.port, 10)
    : url.protocol === "https:"
    ? 443
    : 80;
  if (!url.hostname || Number.isNaN(port)) {
    throw new Error("could not parse host/port");
  }
  return { hostname: url.hostname, port };
}

async function tcpOpen(hostname: string, port: number, timeoutMs: number): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`TCP connect timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    Deno.connect({ hostname, port })
      .then((conn) => {
        clearTimeout(timer);
        conn.close();
        resolve();
      })
      .catch((e) => {
        clearTimeout(timer);
        reject(e instanceof Error ? e : new Error(String(e)));
      });
  });
}

/**
 * One-line startup visibility for teleconsultation / self-hosted Jitsi.
 * Does not log secrets. Optional probe uses JITSI_PUBLIC_URL (same value as infra/jitsi PUBLIC_URL):
 * opens a TCP socket to host:port only (no TLS), so self-signed Meet still checks cleanly.
 */
export async function logJitsiStartup(): Promise<void> {
  const domain = config.JITSI_DOMAIN.trim();
  const appId = config.JITSI_APP_ID.trim();
  const secret = config.JITSI_APP_SECRET.trim();

  if (!domain || !appId || !secret) {
    console.log(
      "📹 Jitsi: teleconsultation not configured (set JITSI_DOMAIN, JITSI_APP_ID, JITSI_APP_SECRET or Vault secret/data/jitsi)",
    );
    return;
  }

  console.log(
    `📹 Jitsi: JWT signing enabled (domain=${domain}, app_id=${appId})`,
  );

  const publicUrl = Deno.env.get("JITSI_PUBLIC_URL")?.trim();
  if (!publicUrl) {
    console.log(
      "📹 Jitsi: reachability probe skipped — set JITSI_PUBLIC_URL to your Meet URL (e.g. https://127.0.0.1:8443) for a TCP check on startup",
    );
    return;
  }

  let hostPort = publicUrl;
  try {
    const { hostname, port } = parseHostPort(publicUrl);
    hostPort = `${hostname}:${port}`;
    await tcpOpen(hostname, port, 5000);
    console.log(
      `📹 Jitsi: TCP reachable ${hostPort} (Meet web port is listening — matches JITSI_PUBLIC_URL)`,
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const connectionRefused =
      /ECONNREFUSED|actively refused|10061/i.test(msg) ||
      /\brefused\b/i.test(msg);
    if (connectionRefused) {
      console.log(
        `📹 Jitsi: nothing listening on ${hostPort} yet (connection refused) — expected if Meet is not running. Start it: cd infra/jitsi && docker compose up -d`,
      );
    } else {
      console.warn(`📹 Jitsi: reachability check failed for ${publicUrl}: ${msg}`);
      console.warn(
        "📹 Jitsi: start the stack from infra/jitsi (docker compose) and match PUBLIC_URL in JITSI_PUBLIC_URL",
      );
    }
  }
}
