/**
 * PR-2 — Marketplace customer auth APIs
 *
 * Requires: migration_135 + migration_136, TEST_DATABASE_URL
 *
 * Run:
 *   deno test --config backend/deno.json --allow-read --allow-env --allow-net --allow-run --unstable-kv tests/backend/marketplace/marketplaceAuth.test.ts
 */

import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { TestDb } from "../../utils/testDb.ts";
import { TestServer } from "../../utils/testServer.ts";

const PORT = 8017;
const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");
const MIGRATION_135 = join(
  REPO_ROOT,
  "backend/migrations/migration_135_marketplace_customer_foundation.sql",
);
const MIGRATION_136 = join(
  REPO_ROOT,
  "backend/migrations/migration_136_marketplace_customer_auth_seed.sql",
);

const testServer = new TestServer(PORT);
const testDb = new TestDb();
const runSeed = Date.now() % 200;
let requestCounter = 1;

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const mktTest = (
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
  const ready = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'marketplace' AND table_name = 'customer_profiles'
     ) AS ok`,
  );
  if (!ready[0]?.ok) {
    await testDb.query(await Deno.readTextFile(MIGRATION_135));
  }
  const role = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM public.roles WHERE name = 'marketplace_customer'
     ) AS ok`,
  );
  if (!role[0]?.ok) {
    await testDb.query(await Deno.readTextFile(MIGRATION_136));
  }
}

function ip(): string {
  return `10.50.${runSeed}.${(requestCounter++ % 200) + 1}`;
}

async function postJson(path: string, body: Record<string, unknown>) {
  const res = await fetch(`${testServer.getBaseUrl()}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": ip(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data: data as Record<string, unknown> };
}

async function getSession(token: string) {
  const res = await fetch(`${testServer.getBaseUrl()}/api/marketplace/auth/session`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Forwarded-For": ip(),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { res, data: data as Record<string, unknown> };
}

mktTest("Marketplace auth - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  await testServer.start();
});

mktTest("Marketplace auth - register creates user + profile + consent", async () => {
  const email = `mkt-reg-${Date.now()}@example.com`;
  const password = "MarketplaceTest!@#456";

  const { res, data } = await postJson("/api/marketplace/auth/register", {
    email,
    password,
    fullName: "Shop Visitor",
  });
  assertEquals(res.status, 201);
  assertEquals(data.requiresVerification, true);
  assertEquals(data.authenticated, false);

  const userId = String(data.userId);
  const profiles = await testDb.query(
    `SELECT profile_origin, status FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
    [userId],
  );
  assertEquals(profiles.length, 1);
  assertEquals(profiles[0].profile_origin, "public_signup");
  assertEquals(profiles[0].status, "active");

  const consents = await testDb.query(
    `SELECT marketing_emails, product_recommendations,
            personalized_marketplace_content, supplier_promotions
     FROM marketplace.consent_preferences WHERE user_id = $1::uuid`,
    [userId],
  );
  assertEquals(consents.length, 1);
  assertEquals(consents[0].marketing_emails, false);
  assertEquals(consents[0].product_recommendations, false);
  assertEquals(consents[0].personalized_marketplace_content, false);
  assertEquals(consents[0].supplier_promotions, false);

  const memberships = await testDb.query(
    `SELECT 1 FROM public.user_tenants WHERE user_id = $1::uuid LIMIT 1`,
    [userId],
  );
  assertEquals(memberships.length, 0);
});

mktTest("Marketplace auth - login after verify creates session without tenant data", async () => {
  const email = `mkt-login-${Date.now()}@example.com`;
  const password = "MarketplaceTest!@#456";

  const reg = await postJson("/api/marketplace/auth/register", {
    email,
    password,
    fullName: "Verified Shopper",
  });
  const userId = String(reg.data.userId);

  await testDb.execute(
    `UPDATE auth.users SET email_verified = true WHERE id = $1::uuid`,
    [userId],
  );

  const login = await postJson("/api/marketplace/auth/login", {
    email,
    password,
  });
  assertEquals(login.res.status, 200);
  assertExists(login.data.access_token);
  assertEquals(login.data.authenticated, true);
  assertEquals(
    (login.data.user as Record<string, unknown>).email,
    email,
  );
  assert(
    login.data.tenant_id === undefined &&
      login.data.memberships === undefined &&
      login.data.prescriptions === undefined,
  );

  const token = String(login.data.access_token);
  const sess = await getSession(token);
  assertEquals(sess.res.status, 200);
  assertEquals(sess.data.authenticated, true);
  const consents = sess.data.consents as Record<string, boolean>;
  assertEquals(consents.marketing, false);
  assertEquals(consents.recommendations, false);
});

mktTest("Marketplace auth - existing patient login ensures marketplace profile", async () => {
  const email = `mkt-patient-${Date.now()}@example.com`;
  const password = "MarketplaceTest!@#456";
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword(password);

  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, 'Existing Patient', 'patient', r.id, true, true
     FROM public.roles r WHERE r.name = 'patient' LIMIT 1
     RETURNING id::text AS id`,
    [email, hash],
  );
  const userId = users[0].id;

  const loginOk = await postJson("/api/marketplace/auth/login", { email, password });
  assertEquals(loginOk.res.status, 200);

  const profiles = await testDb.query(
    `SELECT profile_origin FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
    [userId],
  );
  assertEquals(profiles.length, 1);
  assertEquals(profiles[0].profile_origin, "sso_link");

  const login2 = await postJson("/api/marketplace/auth/login", { email, password });
  assertEquals(login2.res.status, 200);
  const count = await testDb.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
    [userId],
  );
  assertEquals(count[0].n, 1);

  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

mktTest("Marketplace auth - suspended profile cannot login", async () => {
  const email = `mkt-susp-${Date.now()}@example.com`;
  const password = "MarketplaceTest!@#456";

  const reg = await postJson("/api/marketplace/auth/register", {
    email,
    password,
    fullName: "Suspended Shopper",
  });
  const userId = String(reg.data.userId);
  await testDb.execute(
    `UPDATE auth.users SET email_verified = true WHERE id = $1::uuid`,
    [userId],
  );
  await testDb.execute(
    `UPDATE marketplace.customer_profiles SET status = 'suspended' WHERE user_id = $1::uuid`,
    [userId],
  );

  const login = await postJson("/api/marketplace/auth/login", {
    email,
    password,
  });
  assertEquals(login.res.status, 403);

  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

mktTest("Marketplace auth - duplicate verified email returns 409", async () => {
  const email = `mkt-dup-${Date.now()}@example.com`;
  const password = "MarketplaceTest!@#456";

  const first = await postJson("/api/marketplace/auth/register", {
    email,
    password,
    fullName: "First",
  });
  await testDb.execute(
    `UPDATE auth.users SET email_verified = true WHERE id = $1::uuid`,
    [String(first.data.userId)],
  );

  const second = await postJson("/api/marketplace/auth/register", {
    email,
    password,
    fullName: "Second",
  });
  assertEquals(second.res.status, 409);

  await testDb.execute(
    `DELETE FROM auth.users WHERE id = $1::uuid`,
    [String(first.data.userId)],
  );
});

mktTest("Marketplace auth - teardown", async () => {
  await testServer.stop();
  await testDb.close();
});
