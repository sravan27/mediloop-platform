import { load } from "https://deno.land/std@0.208.0/dotenv/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.208.0/path/mod.ts";
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { vaultService } from "../shared/services/vaultService.ts";

/** Host only, for Mediloop `JITSI_DOMAIN` / JWT `sub` when only `PUBLIC_URL` is set in infra/jitsi/.env */
function hostFromPublicUrl(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  try {
    return new URL(s).hostname;
  } catch {
    return "";
  }
}

/**
 * Merge `infra/jitsi/.env` into the process for this script only (unset keys only).
 * Lets `deno task setup-vault` seed Vault `secret/data/jitsi` from the same file Docker Compose uses,
 * while `backend/.env.development` (via loadEnvironment) still wins for any key already set.
 */
async function mergeInfraJitsiEnvForVaultSetup(): Promise<void> {
  const scriptDir = dirname(fromFileUrl(import.meta.url));
  const envPath = join(scriptDir, "..", "..", "infra", "jitsi", ".env");
  try {
    await Deno.stat(envPath);
  } catch {
    console.log(
      "ℹ️  No infra/jitsi/.env — only backend env / Vault UI can supply JITSI_* for Vault",
    );
    return;
  }
  try {
    const env = await load({ envPath, allowEmptyValues: true });
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined || value === "") continue;
      if (!Deno.env.get(key)) {
        Deno.env.set(key, String(value));
      }
    }
    if (!Deno.env.get("JITSI_DOMAIN")) {
      const host = hostFromPublicUrl(Deno.env.get("PUBLIC_URL") || "");
      if (host) {
        Deno.env.set("JITSI_DOMAIN", host);
        console.log(
          `🔧 JITSI_DOMAIN derived from infra/jitsi/.env PUBLIC_URL → ${host}`,
        );
      }
    }
    console.log(`✅ Merged unset keys from infra/jitsi/.env (${envPath})`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.warn("⚠️  Could not read infra/jitsi/.env:", msg);
  }
}
async function enableKVSecretsEngine() {
  const vaultUrl = Deno.env.get("VAULT_URL") || "http://localhost:8200";
  const vaultToken = Deno.env.get("VAULT_TOKEN") || "";

  try {
    const response = await fetch(`${vaultUrl}/v1/sys/mounts/secret`, {
      method: "POST",
      headers: {
        "X-Vault-Token": vaultToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "kv",
        options: {
          version: "2",
        },
      }),
    });

    // If it returns 400, the engine might already be enabled
    if (response.status === 400) {
      console.log("🔍 KV secrets engine already enabled or path exists");
      return;
    }

    if (!response.ok) {
      throw new Error(
        `Failed to enable KV engine: ${response.status} ${response.statusText}`,
      );
    }

    console.log("✅ KV secrets engine enabled successfully");
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.log("⚠️  KV engine setup warning (might already exist):", msg);
  }
}

async function setupVault() {
  console.log("🔧 Setting up HashiCorp Vault with secrets...");

  // Load backend/.env.development (or .env.production), then fill gaps from infra/jitsi/.env
  await loadEnvironment();
  await mergeInfraJitsiEnvForVaultSetup();

  try {
    // First, enable the KV secrets engine if it's not already enabled
    console.log("🔧 Enabling KV secrets engine...");
    await enableKVSecretsEngine();

    // Wait a moment for the engine to be fully enabled
    await new Promise((resolve) => setTimeout(resolve, 1000));

    console.log("✅ KV secrets engine enabled successfully");

    // Get the complete database URLs with all parameters
    // Use environment variables if available, otherwise use the complete default URLs
    const databaseUrl =
      Deno.env.get("DATABASE_URL") ||
      "postgresql://neondb_owner:npg_DUFXR9MiPsf1@ep-small-base-a900n0vb-pooler.gwc.azure.neon.tech/neondb?sslmode=require&channel_binding=require";

    // Set complete URLs for both dev and prod environments - use same structure as DATABASE_URL
    const databaseUrlDev =
      Deno.env.get("DATABASE_URL_DEV") ||
      "postgresql://neondb_owner:npg_DUFXR9MiPsf1@ep-lively-thunder-a9vxzytc-pooler.gwc.azure.neon.tech/neondb?sslmode=require&channel_binding=require";
    const databaseUrlProd =
      Deno.env.get("DATABASE_URL_PROD") ||
      "postgresql://neondb_owner:npg_DUFXR9MiPsf1@ep-small-base-a900n0vb-pooler.gwc.azure.neon.tech/neondb?sslmode=require&channel_binding=require";

    console.log("🔍 Debug - URLs before storing:");
    console.log("  DATABASE_URL length:", databaseUrl.length);
    console.log("  DATABASE_URL_DEV length:", databaseUrlDev.length);
    console.log("  DATABASE_URL_PROD length:", databaseUrlProd.length);
    console.log("  DATABASE_URL:", databaseUrl);
    console.log("  DATABASE_URL_DEV:", databaseUrlDev);
    console.log("  DATABASE_URL_PROD:", databaseUrlProd);

    console.log("📝 Storing auth/database/email/sms secrets...");
    await vaultService.setSecret("auth", {
      DATABASE_URL: databaseUrl,
      DATABASE_URL_DEV: databaseUrlDev,
      DATABASE_URL_PROD: databaseUrlProd,
      JWT_SECRET: Deno.env.get("JWT_SECRET") || "your-super-secret-jwt-key",
      RESEND_API_KEY: Deno.env.get("RESEND_API_KEY") || "",
      RESEND_FROM_EMAIL:
        Deno.env.get("RESEND_FROM_EMAIL") || "noreply@notifications.mediloop.lu",
      SMS_PROVIDER: Deno.env.get("SMS_PROVIDER") || "twilio",
      SMS_API_KEY: Deno.env.get("SMS_API_KEY") || "",
      SMS_API_SECRET: Deno.env.get("SMS_API_SECRET") || "",
      SMS_SENDER_ID: Deno.env.get("SMS_SENDER_ID") || "",
    });

    console.log(
      "✅ Auth secrets stored in Vault (database + jwt + email + sms)",
    );

    // OAuth secrets
    await vaultService.setSecret("oauth", {
      GOOGLE_CLIENT_SECRET: Deno.env.get("GOOGLE_CLIENT_SECRET") || "",
      FRANCECONNECT_CLIENT_SECRET:
        Deno.env.get("FRANCECONNECT_CLIENT_SECRET") || "",
      LUXTRUST_CLIENT_SECRET: Deno.env.get("LUXTRUST_CLIENT_SECRET") || "",
    });
    console.log("✅ OAuth secrets stored in Vault");

    // Legacy secrets (during transition)
    await vaultService.setSecret("legacy", {
      SUPABASE_URL: Deno.env.get("SUPABASE_URL") || "",
      SUPABASE_SERVICE_KEY: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
    });
    console.log("✅ Legacy secrets stored in Vault");

    // Teleconsultation / self-hosted Jitsi (see `secret/data/jitsi` in env.ts).
    // Vault always stores Mediloop keys JITSI_*; JWT_APP_* are optional env aliases
    // (same values as in infra/jitsi/.env) so setup-vault picks them up without duplicating secrets in this file.
    await vaultService.setSecret("jitsi", {
      JITSI_DOMAIN: Deno.env.get("JITSI_DOMAIN") || "",
      JITSI_APP_ID:
        Deno.env.get("JITSI_APP_ID") || Deno.env.get("JWT_APP_ID") || "",
      JITSI_APP_SECRET:
        Deno.env.get("JITSI_APP_SECRET") ||
        Deno.env.get("JWT_APP_SECRET") ||
        "",
    });
    console.log(
      "✅ Jitsi secrets stored in Vault (secret/data/jitsi — from backend/.env.* + infra/jitsi/.env, or edit in Vault UI)",
    );

    console.log("🎉 Vault setup completed successfully!");
    console.log("");
    console.log(
      "💡 All database URLs now include complete connection strings with:",
    );
    console.log("   - sslmode=require");
    console.log("   - channel_binding=require");
    console.log("");
    console.log(
      "💡 To update with your actual passwords, set environment variables and run setup again:",
    );
    console.log(
      "   set DATABASE_URL_DEV=postgresql://neondb_owner:YOUR_DEV_PASSWORD@ep-lively-thunder-a9vxzytc-pooler.gwc.azure.neon.tech/neondb?sslmode=require&channel_binding=require",
    );
    console.log(
      "   set DATABASE_URL_PROD=postgresql://neondb_owner:YOUR_PROD_PASSWORD@ep-small-base-a900n0vb-pooler.gwc.azure.neon.tech/neondb?sslmode=require&channel_binding=require",
    );
    console.log("   deno task setup-vault");
  } catch (error) {
    console.error("❌ Failed to setup Vault:", error);
    Deno.exit(1);
  }
}

if (import.meta.main) {
  await setupVault();
}
