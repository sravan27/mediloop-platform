/**
 * PR-3 — Public apps OAuth SSO (authorization code + PKCE)
 *
 * Requires: migrations 135, 136, 137 + TEST_DATABASE_URL
 *
 * Run:
 *   deno test --config backend/deno.json --allow-read --allow-env --allow-net --allow-run --unstable-kv tests/backend/marketplace/oauthSso.test.ts
 */

import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { TestDb } from "../../utils/testDb.ts";
import { TestServer } from "../../utils/testServer.ts";
import {
  generateCodeVerifier,
  sha256Base64Url,
} from "../../../backend/modules/auth/services/oauthPkce.ts";

const PORT = 8018;
const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");
const MIGRATION_135 = join(
  REPO_ROOT,
  "backend/migrations/migration_135_marketplace_customer_foundation.sql",
);
const MIGRATION_136 = join(
  REPO_ROOT,
  "backend/migrations/migration_136_marketplace_customer_auth_seed.sql",
);
const MIGRATION_137 = join(
  REPO_ROOT,
  "backend/migrations/migration_137_oauth_authorization_codes.sql",
);

const REDIRECT_URI = "http://localhost:3004/auth/callback";

const testServer = new TestServer(PORT);
const testDb = new TestDb();
const runSeed = Date.now() % 200;
let requestCounter = 1;

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const oauthTest = (
  name: string,
  fn: (t: Deno.TestContext) => void | Promise<void>,
) =>
  Deno.test({
    name,
    ignore: !hasDatabaseUrl,
    sanitizeResources: false,
    sanitizeOps: false,
  }, fn);

async function applyMigrationsIfNeeded(): Promise<void> {
  const m135 = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'marketplace' AND table_name = 'customer_profiles'
     ) AS ok`,
  );
  if (!m135[0]?.ok) {
    await testDb.query(await Deno.readTextFile(MIGRATION_135));
  }
  const m136 = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM public.roles WHERE name = 'marketplace_customer'
     ) AS ok`,
  );
  if (!m136[0]?.ok) {
    await testDb.query(await Deno.readTextFile(MIGRATION_136));
  }
  const m137 = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'auth' AND table_name = 'oauth_authorization_codes'
     ) AS ok`,
  );
  if (!m137[0]?.ok) {
    await testDb.query(await Deno.readTextFile(MIGRATION_137));
  }
}

function ip(): string {
  return `10.51.${runSeed}.${(requestCounter++ % 200) + 1}`;
}

async function createVerifiedUserWithToken(options?: {
  skipMarketplaceLogin?: boolean;
}): Promise<{
  userId: string;
  email: string;
  token: string;
}> {
  const email = `oauth-sso-${Date.now()}-${requestCounter}@example.com`;
  const password = "OAuthSsoTest!@#456";
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword(password);

  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, 'SSO User', 'patient', r.id, true, true
     FROM public.roles r WHERE r.name = 'patient' LIMIT 1
     RETURNING id::text AS id`,
    [email, hash],
  );
  const userId = users[0].id;

  if (options?.skipMarketplaceLogin) {
    const { enhancedJwtService } = await import(
      "../../../backend/modules/auth/services/enhancedJwtService.ts"
    );
    const { MARKETPLACE_SESSION_TENANT_ID } = await import(
      "../../../backend/modules/marketplace/constants/marketplaceSessionTenant.ts"
    );
    const tokenData = await enhancedJwtService.createTokenWithTenantId(
      userId,
      email,
      "patient",
      MARKETPLACE_SESSION_TENANT_ID,
      ip(),
      "oauth-sso-test",
    );
    return { userId, email, token: tokenData.token };
  }

  const loginRes = await fetch(
    `${testServer.getBaseUrl()}/api/marketplace/auth/login`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": ip(),
      },
      body: JSON.stringify({ email, password }),
    },
  );
  const loginData = await loginRes.json() as Record<string, unknown>;
  assertEquals(loginRes.status, 200, JSON.stringify(loginData));
  assertExists(loginData.access_token);

  return { userId, email, token: String(loginData.access_token) };
}

async function authorizeLink(
  token: string,
  overrides: Record<string, string> = {},
): Promise<{
  res: Response;
  data: Record<string, unknown>;
  codeVerifier: string;
}> {
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const body = {
    client_id: "marketplace",
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    state: crypto.randomUUID(),
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    ...overrides,
  };
  const res = await fetch(
    `${testServer.getBaseUrl()}/api/auth/oauth/authorize/link`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "X-Forwarded-For": ip(),
      },
      body: JSON.stringify(body),
    },
  );
  const data = await res.json().catch(() => ({})) as Record<string, unknown>;
  return { res, data, codeVerifier };
}

function parseCodeFromRedirect(redirectUrl: string): string {
  const u = new URL(redirectUrl);
  const code = u.searchParams.get("code");
  assertExists(code);
  return code;
}

async function exchangeToken(
  code: string,
  codeVerifier: string,
  redirectUri = REDIRECT_URI,
) {
  return await fetch(`${testServer.getBaseUrl()}/api/auth/oauth/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": ip(),
    },
    body: JSON.stringify({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: "marketplace",
      code_verifier: codeVerifier,
    }),
  });
}

oauthTest("OAuth SSO - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  await testServer.start();
});

oauthTest(
  "OAuth SSO - valid authorize creates code and marketplace callback redirect",
  async () => {
    const { userId, token } = await createVerifiedUserWithToken();
    const { res, data, codeVerifier } = await authorizeLink(token);
    assertEquals(res.status, 200);
    const redirectUrl = String(data.redirect_url);
    assert(redirectUrl.startsWith(REDIRECT_URI));
    const code = parseCodeFromRedirect(redirectUrl);

    const hashes = await testDb.query(
      `SELECT code_hash FROM auth.oauth_authorization_codes WHERE consumed_at IS NULL`,
    );
    assert(hashes.length >= 1);
    const rawStored = await testDb.query(
      `SELECT 1 FROM auth.oauth_authorization_codes WHERE code_hash = $1`,
      [code],
    );
    assertEquals(rawStored.length, 0);

    const tokenRes = await exchangeToken(code, codeVerifier);
    const tokenData = await tokenRes.json() as Record<string, unknown>;
    assertEquals(tokenRes.status, 200);
    assertExists(tokenData.access_token);
    assertEquals(tokenData.authenticated, true);

    await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
  },
);

oauthTest("OAuth SSO - invalid client_id rejected", async () => {
  const { token } = await createVerifiedUserWithToken();
  const { res } = await authorizeLink(token, { client_id: "unknown_app" });
  assertEquals(res.status, 400);
});

oauthTest("OAuth SSO - invalid redirect_uri rejected", async () => {
  const { token } = await createVerifiedUserWithToken();
  const { res } = await authorizeLink(token, {
    redirect_uri: "https://evil.example/callback",
  });
  assertEquals(res.status, 400);
});

oauthTest("OAuth SSO - missing PKCE challenge rejected", async () => {
  const { token } = await createVerifiedUserWithToken();
  const res = await fetch(
    `${testServer.getBaseUrl()}/api/auth/oauth/authorize/link`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "X-Forwarded-For": ip(),
      },
      body: JSON.stringify({
        client_id: "marketplace",
        redirect_uri: REDIRECT_URI,
        response_type: "code",
        code_challenge_method: "S256",
      }),
    },
  );
  assertEquals(res.status, 400);
});

oauthTest("OAuth SSO - unsupported PKCE method rejected", async () => {
  const { token } = await createVerifiedUserWithToken();
  const codeVerifier = generateCodeVerifier();
  const res = await fetch(
    `${testServer.getBaseUrl()}/api/auth/oauth/authorize/link`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "X-Forwarded-For": ip(),
      },
      body: JSON.stringify({
        client_id: "marketplace",
        redirect_uri: REDIRECT_URI,
        response_type: "code",
        code_challenge: codeVerifier,
        code_challenge_method: "plain",
      }),
    },
  );
  assertEquals(res.status, 400);
});

oauthTest("OAuth SSO - token exchange succeeds with valid verifier", async () => {
  const { token, userId } = await createVerifiedUserWithToken();
  const link = await authorizeLink(token);
  const code = parseCodeFromRedirect(String(link.data.redirect_url));
  const tokenRes = await exchangeToken(code, link.codeVerifier);
  assertEquals(tokenRes.status, 200);
  const body = await tokenRes.json() as Record<string, unknown>;
  assertEquals((body.user as Record<string, unknown>).id, userId);
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

oauthTest("OAuth SSO - token exchange fails with wrong verifier", async () => {
  const { token, userId } = await createVerifiedUserWithToken();
  const link = await authorizeLink(token);
  const code = parseCodeFromRedirect(String(link.data.redirect_url));
  const badVerifier = generateCodeVerifier();
  const tokenRes = await exchangeToken(code, badVerifier);
  assertEquals(tokenRes.status, 400);
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

oauthTest("OAuth SSO - authorization code cannot be reused", async () => {
  const { token, userId } = await createVerifiedUserWithToken();
  const link = await authorizeLink(token);
  const code = parseCodeFromRedirect(String(link.data.redirect_url));
  const first = await exchangeToken(code, link.codeVerifier);
  assertEquals(first.status, 200);
  const second = await exchangeToken(code, link.codeVerifier);
  assertEquals(second.status, 400);
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

oauthTest("OAuth SSO - expired authorization code cannot be used", async () => {
  const { token, userId } = await createVerifiedUserWithToken();
  const link = await authorizeLink(token);
  const code = parseCodeFromRedirect(String(link.data.redirect_url));
  await testDb.execute(
    `UPDATE auth.oauth_authorization_codes SET expires_at = now() - interval '1 minute'
     WHERE consumed_at IS NULL`,
  );
  const tokenRes = await exchangeToken(code, link.codeVerifier);
  assertEquals(tokenRes.status, 400);
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

oauthTest(
  "OAuth SSO - token exchange creates missing marketplace customer profile",
  async () => {
    const { token, userId } = await createVerifiedUserWithToken({
      skipMarketplaceLogin: true,
    });
    await testDb.execute(
      `DELETE FROM marketplace.consent_preferences WHERE user_id = $1::uuid`,
      [userId],
    );
    await testDb.execute(
      `DELETE FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
      [userId],
    );
    const profilesBefore = await testDb.query(
      `SELECT 1 FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
      [userId],
    );
    assertEquals(profilesBefore.length, 0);

    const link = await authorizeLink(token);
    const code = parseCodeFromRedirect(String(link.data.redirect_url));
    const tokenRes = await exchangeToken(code, link.codeVerifier);
    assertEquals(tokenRes.status, 200);

    const profiles = await testDb.query(
      `SELECT profile_origin, status FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
      [userId],
    );
    assertEquals(profiles.length, 1);
    assertEquals(profiles[0].profile_origin, "sso_link");
    assertEquals(profiles[0].status, "active");
    await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
  },
);

oauthTest(
  "OAuth SSO - token exchange creates missing consent preferences",
  async () => {
    const { token, userId } = await createVerifiedUserWithToken();
    const link = await authorizeLink(token);
    const code = parseCodeFromRedirect(String(link.data.redirect_url));
    await exchangeToken(code, link.codeVerifier);

    const consents = await testDb.query(
      `SELECT marketing_emails FROM marketplace.consent_preferences WHERE user_id = $1::uuid`,
      [userId],
    );
    assertEquals(consents.length, 1);
    assertEquals(consents[0].marketing_emails, false);
    await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
  },
);

oauthTest(
  "OAuth SSO - token response has no clinical or tenant-sensitive data",
  async () => {
    const { token, userId } = await createVerifiedUserWithToken();
    const link = await authorizeLink(token);
    const code = parseCodeFromRedirect(String(link.data.redirect_url));
    const tokenRes = await exchangeToken(code, link.codeVerifier);
    const body = await tokenRes.json() as Record<string, unknown>;
    assert(
      body.tenant_id === undefined &&
        body.memberships === undefined &&
        body.prescriptions === undefined &&
        body.clinical === undefined,
    );
    const memberships = await testDb.query(
      `SELECT 1 FROM public.user_tenants WHERE user_id = $1::uuid LIMIT 1`,
      [userId],
    );
    assertEquals(memberships.length, 0);
    await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
  },
);

oauthTest("OAuth SSO - authorize/link stores safe returnTo", async () => {
  const { token, userId } = await createVerifiedUserWithToken({
    skipMarketplaceLogin: true,
  });
  const link = await authorizeLink(token, { returnTo: "/products/item-1" });
  assertEquals(link.res.status, 200);
  const code = parseCodeFromRedirect(String(link.data.redirect_url));
  const tokenRes = await exchangeToken(code, link.codeVerifier);
  const body = await tokenRes.json() as Record<string, unknown>;
  assertEquals(tokenRes.status, 200);
  assertEquals(body.return_to, "/products/item-1");
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

oauthTest("OAuth SSO - authorize/link rejects unsafe returnTo", async () => {
  const { token, userId } = await createVerifiedUserWithToken({
    skipMarketplaceLogin: true,
  });
  const link = await authorizeLink(token, { returnTo: "https://evil.com" });
  assertEquals(link.res.status, 200);
  const rows = await testDb.query<{ return_to: string | null }>(
    `SELECT return_to FROM auth.oauth_authorization_codes
     WHERE user_id = $1::uuid ORDER BY created_at DESC LIMIT 1`,
    [userId],
  );
  assertEquals(rows[0]?.return_to, null);
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

oauthTest("OAuth SSO - teardown", async () => {
  await testServer.stop();
  await testDb.close();
});
