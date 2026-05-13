/**
 * One-shot local dev: start Vault (Docker), seed secrets, Jitsi Meet (Docker), MinIO (Docker),
 * HAPI FHIR (Docker), then run the Deno API (blocks).
 *
 * Usage (from `backend/`):
 *   deno task start-app
 *
 * Prerequisites: Docker running; `docker-compose.vault.yml` in `backend/`; `infra/jitsi/.env` (from `jitsi.docker.env.example` + `gen-passwords.sh`).
 * MinIO: `infra/minio/docker-compose.yml` (S3-compatible API on 127.0.0.1:9000 when using `S3_COMPAT_ENDPOINT` in `.env.development`).
 * HAPI FHIR: `docker-compose.fhir.yml` at repo root (FHIR R4 on http://localhost:8080, PostgreSQL on port 5433).
 */
import { load } from "@std/dotenv";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.208.0/path/mod.ts";

const scriptDir = dirname(fromFileUrl(import.meta.url));
const backendRoot = join(scriptDir, "..");
const repoRoot = join(backendRoot, "..");
const infraJitsi = join(repoRoot, "infra", "jitsi");
const infraMinio = join(repoRoot, "infra", "minio");
const minioCompose = join(infraMinio, "docker-compose.yml");
const jitsiEnvFile = join(infraJitsi, ".env");
const vaultCompose = join(backendRoot, "docker-compose.vault.yml");
const fhirCompose = join(repoRoot, "docker-compose.fhir.yml");

const VAULT_URL = Deno.env.get("VAULT_URL") || "http://localhost:8200";

async function run(
  cmd: string[],
  options: { cwd?: string; env?: Record<string, string> } = {},
): Promise<void> {
  const c = new Deno.Command(cmd[0], {
    args: cmd.slice(1),
    cwd: options.cwd ?? backendRoot,
    env: { ...Deno.env.toObject(), ...options.env },
    stdout: "inherit",
    stderr: "inherit",
  });
  const out = await c.output();
  if (!out.success) {
    Deno.exit(out.code);
  }
}

async function waitForVaultReady(): Promise<void> {
  const max = 45;
  for (let i = 0; i < max; i++) {
    try {
      const r = await fetch(`${VAULT_URL}/v1/sys/health`);
      if (r.ok || r.status === 429 || r.status === 472 || r.status === 473) {
        console.log("✅ Vault is reachable");
        return;
      }
    } catch {
      /* not up yet */
    }
    if (i === 0) {
      console.log("⏳ Waiting for Vault to become ready…");
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.error("❌ Vault did not become ready in time:", VAULT_URL);
  Deno.exit(1);
}

async function waitForJitsiWebPort(maxSeconds: number): Promise<void> {
  let host = "127.0.0.1";
  let port = 8443;
  try {
    const parsed = await load({ envPath: jitsiEnvFile, allowEmptyValues: true });
    const publicUrl = parsed.PUBLIC_URL?.trim();
    if (publicUrl) {
      try {
        const u = new URL(publicUrl);
        host = u.hostname;
        port = u.port ? parseInt(u.port, 10) : (u.protocol === "https:" ? 443 : 80);
      } catch {
        /* keep defaults */
      }
    } else if (parsed.HTTPS_PORT) {
      const p = parseInt(String(parsed.HTTPS_PORT), 10);
      if (!Number.isNaN(p)) port = p;
    }
  } catch {
    /* defaults */
  }

  for (let i = 0; i < maxSeconds; i++) {
    try {
      const conn = await Deno.connect({ hostname: host, port });
      conn.close();
      console.log(`✅ Jitsi web port is reachable (${host}:${port})`);
      return;
    } catch {
      if (i === 0) {
        console.log(`⏳ Waiting for Jitsi Meet on ${host}:${port} (first boot can take 1–2 minutes)…`);
      }
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.warn(
    `⚠️ Jitsi did not accept TCP on ${host}:${port} within ${maxSeconds}s — API will start anyway; check: cd infra/jitsi && docker compose logs web`,
  );
}

/** Matches default `S3_COMPAT_ENDPOINT=http://127.0.0.1:9000` in backend `.env.development`. */
async function waitForMinioApiPort(maxSeconds: number): Promise<void> {
  const host = "127.0.0.1";
  const port = 9000;
  for (let i = 0; i < maxSeconds; i++) {
    try {
      const conn = await Deno.connect({ hostname: host, port });
      conn.close();
      console.log(`✅ MinIO S3 API is reachable (${host}:${port})`);
      return;
    } catch {
      if (i === 0) {
        console.log(`⏳ Waiting for MinIO on ${host}:${port}…`);
      }
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.warn(
    `⚠️ MinIO did not accept TCP on ${host}:${port} within ${maxSeconds}s — API will start anyway; check: docker compose -f infra/minio/docker-compose.yml logs`,
  );
}

async function waitForHapiFhir(maxSeconds: number): Promise<void> {
  const url = "http://localhost:8080/fhir/metadata";
  for (let i = 0; i < maxSeconds; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) {
        console.log("✅ HAPI FHIR is ready (http://localhost:8080)");
        return;
      }
    } catch {
      if (i === 0) {
        console.log("⏳ Waiting for HAPI FHIR server on http://localhost:8080 (first boot can take 30–60s)…");
      }
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.warn(
    `⚠️ HAPI FHIR did not return OK on ${url} within ${maxSeconds}s — API will start anyway; check: docker compose -f docker-compose.fhir.yml logs hapi-fhir`,
  );
}

async function runDockerComposeDetached(
  argsAfterCompose: string[],
  cwd: string,
  label: string,
): Promise<void> {
  console.log(`\n▶ ${label}`);
  console.log(`   docker compose ${argsAfterCompose.join(" ")}`);
  console.log(`   (cwd: ${cwd})\n`);
  await run(["docker", "compose", ...argsAfterCompose], { cwd });
  console.log(`✅ ${label} — compose command finished (containers run in background).\n`);
}

async function printComposePs(
  composeFile: string,
  cwd: string,
  label: string,
): Promise<void> {
  console.log(`── ${label}: docker compose ps ──`);
  const c = new Deno.Command("docker", {
    args: ["compose", "-f", composeFile, "ps"],
    cwd,
    stdout: "inherit",
    stderr: "inherit",
  });
  const out = await c.output();
  if (!out.success) {
    console.warn(`⚠️ docker compose ps exited ${out.code} (${label})`);
  }
  console.log("");
}


console.log("🔐 start-app — Vault + setup-vault + Jitsi + MinIO + HAPI FHIR + API (foreground)\n");

await runDockerComposeDetached(
  ["-f", vaultCompose, "up", "-d"],
  backendRoot,
  "Vault stack",
);

await waitForVaultReady();
await new Promise((r) => setTimeout(r, 1500));

await run([Deno.execPath(), "task", "setup-vault"], { cwd: backendRoot });

try {
  await Deno.stat(jitsiEnvFile);
} catch {
  console.error(
    "❌ Missing infra/jitsi/.env — copy infra/jitsi/jitsi.docker.env.example to infra/jitsi/.env, run bash gen-passwords.sh, then retry.",
  );
  Deno.exit(1);
}

await runDockerComposeDetached(["up", "-d"], infraJitsi, "Jitsi Meet");
await waitForJitsiWebPort(150);

await runDockerComposeDetached(
  ["-f", minioCompose, "up", "-d"],
  repoRoot,
  "MinIO (local S3 — API http://127.0.0.1:9000, console http://localhost:9001)",
);
await waitForMinioApiPort(45);
await printComposePs(minioCompose, repoRoot, "MinIO");

await runDockerComposeDetached(
  ["-f", fhirCompose, "up", "-d"],
  repoRoot,
  "HAPI FHIR R4 (http://localhost:8080, PostgreSQL on port 5433)",
);
await waitForHapiFhir(180);

console.log("\n🚀 Starting API (this process stays in the foreground)…\n");
await run([Deno.execPath(), "task", "start-dev"], { cwd: backendRoot });
