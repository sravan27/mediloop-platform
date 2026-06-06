/**
 * One-shot local dev: start Vault (Docker), seed secrets, Jitsi Meet (Docker), MinIO (Docker),
 * HAPI FHIR (Docker), Redis (Docker), Node notification workers, then run the Deno API (blocks).
 *
 * Usage (from `backend/`):
 *   deno task start-app
 *
 * Prerequisites: Docker running; `docker-compose.vault.yml` in `backend/`; `infra/jitsi/.env` (from `jitsi.docker.env.example` + `gen-passwords.sh`).
 * MinIO: `infra/minio/docker-compose.yml` (S3-compatible API on 127.0.0.1:9000 when using `S3_COMPAT_ENDPOINT` in `.env.development`).
 * HAPI FHIR: `docker-compose.fhir.yml` at repo root (FHIR R4 on http://localhost:8080, PostgreSQL on port 5433).
 * Redis: `docker-compose.yml` in `backend/` (container `mediloop_redis` on localhost:6379).
 * Workers: `workers/` at repo root (`npm run start` — notification queue processing).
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
const redisCompose = join(backendRoot, "docker-compose.yml");
const fhirCompose = join(repoRoot, "docker-compose.fhir.yml");
const workersRoot = join(repoRoot, "workers");

const isWindows = Deno.build.os === "windows";
let workersChild: Deno.ChildProcess | null = null;
let shuttingDown = false;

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

async function isRedisContainerRunning(): Promise<boolean> {
  const c = new Deno.Command("docker", {
    args: ["ps", "--filter", "name=mediloop_redis", "--format", "{{.Names}}"],
    stdout: "piped",
    stderr: "piped",
  });
  const out = await c.output();
  if (!out.success) return false;
  return new TextDecoder().decode(out.stdout).trim().includes("mediloop_redis");
}

async function waitForRedisPort(maxSeconds: number): Promise<void> {
  const host = "127.0.0.1";
  const port = 6379;
  for (let i = 0; i < maxSeconds; i++) {
    try {
      const conn = await Deno.connect({ hostname: host, port });
      conn.close();
      console.log(`✅ Redis is reachable (${host}:${port})`);
      return;
    } catch {
      if (i === 0) {
        console.log(`⏳ Waiting for Redis on ${host}:${port}…`);
      }
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.error(`❌ Redis did not accept TCP on ${host}:${port} within ${maxSeconds}s`);
  Deno.exit(1);
}

async function loadEnvFile(path: string): Promise<Record<string, string>> {
  try {
    return await load({
      envPath: path,
      allowEmptyValues: true,
      export: false,
    });
  } catch {
    return {};
  }
}

async function loadBackendEnvForWorkers(): Promise<Record<string, string>> {
  const env: Record<string, string> = {};

  // Match Deno API: repo-root `.env.development` is the primary dev config.
  for (const file of [
    join(repoRoot, ".env.development"),
    join(backendRoot, ".env"),
    join(backendRoot, ".env.development"),
  ]) {
    Object.assign(env, await loadEnvFile(file));
  }

  const envTestPath = join(repoRoot, ".env.test");
  try {
    if ((await Deno.stat(envTestPath)).isFile) {
      const testEnv = await loadEnvFile(envTestPath);
      for (const [key, value] of Object.entries(testEnv)) {
        if (!env[key]) env[key] = value;
      }
    }
  } catch {
    /* optional */
  }

  env.NODE_ENV = env.NODE_ENV || "development";
  env.REDIS_HOST = env.REDIS_HOST || "localhost";
  env.REDIS_PORT = env.REDIS_PORT || "6379";

  // Workers historically use DATABASE_URL_DEV; API uses DATABASE_URL.
  if (!env.DATABASE_URL_DEV && env.DATABASE_URL) {
    env.DATABASE_URL_DEV = env.DATABASE_URL;
  }
  if (!env.DATABASE_URL && env.DATABASE_URL_DEV) {
    env.DATABASE_URL = env.DATABASE_URL_DEV;
  }

  return env;
}

async function ensureWorkersDependencies(): Promise<void> {
  try {
    await Deno.stat(join(workersRoot, "node_modules"));
    return;
  } catch {
    console.log("📦 Installing worker dependencies (first run)…\n");
    await run(
      isWindows ? ["cmd", "/c", "npm", "install"] : ["npm", "install"],
      { cwd: workersRoot },
    );
    console.log("✅ Worker dependencies installed.\n");
  }
}

async function spawnWorkers(): Promise<void> {
  const workerEnv = {
    ...Deno.env.toObject(),
    ...(await loadBackendEnvForWorkers()),
  };

  // Use `npm run start` (plain node) — not `dev` (nodemon). Nodemon restarts workers on
  // Windows Ctrl+C and leaves orphan node processes attached to this console.
  console.log("\n▶ Notification workers (background)");
  console.log(`   npm run start`);
  console.log(`   (cwd: ${workersRoot})\n`);

  workersChild = isWindows
    ? new Deno.Command("cmd", {
      args: ["/c", "npm", "run", "start"],
      cwd: workersRoot,
      env: workerEnv,
      stdout: "inherit",
      stderr: "inherit",
    }).spawn()
    : new Deno.Command("npm", {
      args: ["run", "start"],
      cwd: workersRoot,
      env: workerEnv,
      stdout: "inherit",
      stderr: "inherit",
    }).spawn();

  console.log(`✅ Workers started in background (pid ${workersChild.pid}).\n`);
}

async function shutdownWorkers(): Promise<void> {
  const child = workersChild;
  const pid = child?.pid;
  workersChild = null;
  if (!child || !pid) return;

  try {
    if (isWindows) {
      // Kill full tree: cmd → npm → node (SIGTERM on spawn handle does not reach children).
      await new Deno.Command("taskkill", {
        args: ["/PID", String(pid), "/T", "/F"],
        stdout: "null",
        stderr: "null",
      }).output();
    } else {
      child.kill("SIGINT");
      await new Promise((r) => setTimeout(r, 750));
      try {
        child.kill("SIGKILL");
      } catch {
        /* already exited */
      }
    }
  } catch {
    /* already exited */
  }
}

async function handleShutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n🛑 Shutting down (${signal})…`);
  await shutdownWorkers();
  Deno.exit(0);
}

Deno.addSignalListener("SIGINT", () => {
  handleShutdown("SIGINT");
});

if (!isWindows) {
  Deno.addSignalListener("SIGTERM", () => {
    handleShutdown("SIGTERM");
  });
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


console.log(
  "🔐 start-app — Vault + setup-vault + Jitsi + MinIO + HAPI FHIR + Redis + workers + API (foreground)\n",
);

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

if (await isRedisContainerRunning()) {
  console.log("✅ Redis container already running (mediloop_redis)\n");
} else {
  await runDockerComposeDetached(["up", "-d", "redis"], backendRoot, "Redis (localhost:6379)");
}
await waitForRedisPort(30);
await printComposePs(redisCompose, backendRoot, "Redis");

try {
  await Deno.stat(workersRoot);
  await ensureWorkersDependencies();
  await spawnWorkers();
} catch {
  console.warn(`⚠️ Workers directory not found at ${workersRoot} — skipping notification workers.\n`);
}

console.log("\n🚀 Starting API (this process stays in the foreground)…\n");
try {
  await run([Deno.execPath(), "task", "start-dev"], { cwd: backendRoot });
} finally {
  await shutdownWorkers();
}
