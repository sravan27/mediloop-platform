/**
 * One-shot local dev: start Vault (Docker), seed secrets, then run the Deno API (blocks).
 *
 * Usage (from `backend/`):
 *   deno task dev:with-vault
 *
 * Prerequisites: Docker running; `docker-compose.vault.yml` in `backend/`.
 */
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.208.0/path/mod.ts";

const scriptDir = dirname(fromFileUrl(import.meta.url));
const backendRoot = join(scriptDir, "..");
const vaultCompose = join(backendRoot, "docker-compose.vault.yml");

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

console.log("🔐 dev:with-vault — Vault container + setup-vault + start-dev\n");

await run([
  "docker",
  "compose",
  "-f",
  vaultCompose,
  "up",
  "-d",
], { cwd: backendRoot });

await waitForVaultReady();
await new Promise((r) => setTimeout(r, 1500));

await run([Deno.execPath(), "task", "setup-vault"], { cwd: backendRoot });

console.log("\n🚀 Starting API (this process stays in the foreground)…\n");
await run([Deno.execPath(), "task", "start-dev"], { cwd: backendRoot });
