import { config } from "../../../shared/config/env.ts";
import { isLuxTrustProductionConfigured } from "./luxtrustSandboxService.ts";

export type LuxTrustOAuthConfig = {
  authorizeUrl: string;
  tokenUrl: string;
  userinfoUrl: string;
  scope: string;
  redirectUri: string;
};

export function getLuxTrustOAuthConfig(): LuxTrustOAuthConfig {
  const serviceUrl = (Deno.env.get("SERVICE_URL") ?? config.SERVICE_URL).replace(
    /\/$/,
    "",
  );
  return {
    authorizeUrl: (Deno.env.get("LUXTRUST_OAUTH_AUTHORIZE_URL") ?? "").trim(),
    tokenUrl: (Deno.env.get("LUXTRUST_OAUTH_TOKEN_URL") ?? "").trim(),
    userinfoUrl: (Deno.env.get("LUXTRUST_OAUTH_USERINFO_URL") ?? "").trim(),
    scope: (Deno.env.get("LUXTRUST_OAUTH_SCOPE") ?? "openid profile email").trim(),
    redirectUri:
      `${serviceUrl}/api/oauth/luxtrust/prescription-attestation/callback`,
  };
}

export function isLuxTrustPrescriptionOAuthReady(): boolean {
  if (!isLuxTrustProductionConfigured()) return false;
  const oauth = getLuxTrustOAuthConfig();
  const clientId = (Deno.env.get("LUXTRUST_CLIENT_ID") ?? "").trim();
  return Boolean(oauth.authorizeUrl && oauth.tokenUrl && clientId);
}

export function assertLuxTrustPrescriptionOAuthReady(): void {
  if (!isLuxTrustProductionConfigured()) {
    throw new Error(
      "LuxTrust production OAuth is not enabled — set LUXTRUST_CLIENT_ID, LUXTRUST_CLIENT_SECRET, and LUXTRUST_PRESCRIPTION_TRUST_SANDBOX=0",
    );
  }
  const oauth = getLuxTrustOAuthConfig();
  if (!oauth.authorizeUrl || !oauth.tokenUrl) {
    throw new Error(
      "LuxTrust OAuth endpoints missing — set LUXTRUST_OAUTH_AUTHORIZE_URL and LUXTRUST_OAUTH_TOKEN_URL",
    );
  }
  const clientId = (Deno.env.get("LUXTRUST_CLIENT_ID") ?? "").trim();
  const clientSecret = (Deno.env.get("LUXTRUST_CLIENT_SECRET") ?? "").trim();
  if (!clientId || !clientSecret) {
    throw new Error("LuxTrust OAuth client credentials missing");
  }
}
