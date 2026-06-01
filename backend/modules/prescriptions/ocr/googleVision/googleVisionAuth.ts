import { create, getNumericDate } from "djwt";

export const GOOGLE_VISION_SCOPE = "https://www.googleapis.com/auth/cloud-vision";
export const GOOGLE_DOCUMENT_AI_SCOPE = "https://www.googleapis.com/auth/cloud-platform";
const TOKEN_AUDIENCE = "https://oauth2.googleapis.com/token";

export type GoogleServiceAccountCredentials = {
  client_email: string;
  private_key: string;
  token_uri?: string;
};

const cachedAccessTokens = new Map<string, { token: string; expiresAtMs: number }>();

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const pemContents = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");
  const binary = Uint8Array.from(atob(pemContents), (c) => c.charCodeAt(0));
  return await crypto.subtle.importKey(
    "pkcs8",
    binary,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

export function getGoogleVisionApiKey(): string | null {
  const key = (Deno.env.get("GOOGLE_VISION_API_KEY") ?? "").trim();
  return key.length > 0 ? key : null;
}

export async function loadGoogleServiceAccountCredentials(): Promise<
  GoogleServiceAccountCredentials | null
> {
  const inlineJson = (Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON") ?? "").trim();
  if (inlineJson) {
    return JSON.parse(inlineJson) as GoogleServiceAccountCredentials;
  }

  const credentialsPath = (Deno.env.get("GOOGLE_APPLICATION_CREDENTIALS") ?? "")
    .trim();
  if (!credentialsPath) return null;

  try {
    const raw = await Deno.readTextFile(credentialsPath);
    return JSON.parse(raw) as GoogleServiceAccountCredentials;
  } catch (err) {
    console.warn("[googleVisionAuth] failed to read service account credentials:", err);
    return null;
  }
}

export async function getGoogleCloudAccessToken(
  scope: string,
): Promise<string | null> {
  const now = Date.now();
  const cached = cachedAccessTokens.get(scope);
  if (cached && cached.expiresAtMs > now + 60_000) {
    return cached.token;
  }

  const credentials = await loadGoogleServiceAccountCredentials();
  if (!credentials?.client_email || !credentials.private_key) return null;

  const key = await importPrivateKey(credentials.private_key);
  const assertion = await create(
    { alg: "RS256", typ: "JWT" },
    {
      iss: credentials.client_email,
      scope,
      aud: TOKEN_AUDIENCE,
      exp: getNumericDate(3600),
      iat: getNumericDate(0),
    },
    key,
  );

  const tokenUri = credentials.token_uri ?? TOKEN_AUDIENCE;
  const res = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Google OAuth token exchange failed (${res.status}): ${body}`);
  }

  const payload = await res.json() as { access_token?: string; expires_in?: number };
  if (!payload.access_token) {
    throw new Error("Google OAuth token exchange returned no access_token");
  }

  cachedAccessTokens.set(scope, {
    token: payload.access_token,
    expiresAtMs: now + (payload.expires_in ?? 3600) * 1000,
  });
  return payload.access_token;
}

export async function getGoogleVisionAccessToken(): Promise<string | null> {
  if (getGoogleVisionApiKey()) return null;
  return getGoogleCloudAccessToken(GOOGLE_VISION_SCOPE);
}

export async function getGoogleDocumentAiAccessToken(): Promise<string | null> {
  return getGoogleCloudAccessToken(GOOGLE_DOCUMENT_AI_SCOPE);
}

/** Test helper — reset cached OAuth token between tests. */
export function resetGoogleVisionAuthCacheForTests(): void {
  cachedAccessTokens.clear();
}
