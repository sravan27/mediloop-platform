/**
 * Clinical scheduling helpers (Neon-backed, no Supabase):
 * - GET /api/clinical/bank-holidays
 * - GET /api/clinical/workspace-doctors
 *
 * Uses test server + TEST_DATABASE_URL (see `tests/utils/testServer.ts`).
 */

import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { TestDb } from "../utils/testDb.ts";
import { TestServer } from "../utils/testServer.ts";

const PORT = 8006;
const testServer = new TestServer(PORT);
const testDb = new TestDb();
const runSeed = Date.now() % 200;
let requestCounter = 1;

let testEmail = "";
let testPassword = "";
let accessToken = "";

const t = (
  name: string,
  fn: (ctx: Deno.TestContext) => void | Promise<void>,
) => Deno.test({ name, sanitizeResources: false, sanitizeOps: false }, fn);

async function postJson(
  path: string,
  body: Record<string, unknown>,
  headers?: Record<string, string>,
) {
  const requestIp = `10.24.${runSeed}.${(requestCounter++ % 200) + 1}`;
  const res = await fetch(`${testServer.getBaseUrl()}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": requestIp,
      ...(headers || {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

async function getJson(
  path: string,
  headers?: Record<string, string>,
) {
  const requestIp = `10.24.${runSeed}.${(requestCounter++ % 200) + 1}`;
  const res = await fetch(`${testServer.getBaseUrl()}${path}`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": requestIp,
      ...(headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

t("Clinical scheduling - setup: DB + test server", async () => {
  await testDb.connect();
  await testServer.start();
});

t("Clinical scheduling - register + verify + login (patient)", async () => {
  const ts = Date.now();
  testEmail = `clinical-sched-${ts}@example.com`;
  testPassword = "ClinicalSched123!@#";

  const reg = await postJson("/api/auth/register", {
    email: testEmail,
    password: testPassword,
    fullName: "Clinical Scheduling Test",
    role: "patient",
  });
  assertEquals(reg.res.status, 201);

  const token = await testDb.getVerificationToken(testEmail);
  assertExists(token);
  const verify = await fetch(
    `${testServer.getBaseUrl()}/api/auth/verify-email?token=${encodeURIComponent(token!)}`,
  );
  assertEquals(verify.status, 200);

  const login = await postJson("/api/auth/login", {
    email: testEmail,
    password: testPassword,
  });
  assertEquals(login.res.status, 200);
  accessToken = String(login.data.access_token || "");
  assert(accessToken.length > 20, "Expected access token");
});

t("Clinical scheduling - GET bank-holidays without auth returns 401", async () => {
  const { res } = await getJson("/api/clinical/bank-holidays?country=Luxembourg");
  assertEquals(res.status, 401);
});

t("Clinical scheduling - GET workspace-doctors without auth returns 401", async () => {
  const { res } = await getJson("/api/clinical/workspace-doctors");
  assertEquals(res.status, 401);
});

t("Clinical scheduling - GET bank-holidays invalid country returns 400", async () => {
  const { res, data } = await getJson(
    "/api/clinical/bank-holidays?country=Germany",
    { Authorization: `Bearer ${accessToken}` },
  );
  assertEquals(res.status, 400);
  assertExists(data.error);
});

t("Clinical scheduling - GET bank-holidays Luxembourg returns 200 with holidays array", async () => {
  const { res, data } = await getJson(
    "/api/clinical/bank-holidays?country=Luxembourg",
    { Authorization: `Bearer ${accessToken}` },
  );
  if (res.status === 500) {
    console.warn(
      "  ⚠️  bank-holidays returned 500 — ensure migration_024 (bank_holidays) is applied on TEST_DATABASE_URL",
    );
  }
  assertEquals(res.status, 200, JSON.stringify(data));
  assert(Array.isArray(data.holidays), "Expected holidays array");
});

t("Clinical scheduling - GET workspace-doctors as patient returns 403", async () => {
  const { res, data } = await getJson("/api/clinical/workspace-doctors", {
    Authorization: `Bearer ${accessToken}`,
  });
  assertEquals(res.status, 403);
  assertExists(data.error);
});

t("Clinical scheduling - teardown", async () => {
  if (testEmail) {
    await testDb.deleteTestUser(testEmail);
  }
  await testServer.stop();
  await testDb.close();
});
