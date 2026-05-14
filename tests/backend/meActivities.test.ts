/**
 * Activity feed API — `/api/me/activities` (Neon `public.activities`).
 */

import {
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { TestDb } from "../utils/testDb.ts";
import { TestServer } from "../utils/testServer.ts";

const PORT = 8016;
const testServer = new TestServer(PORT);
const testDb = new TestDb();
const runSeed = Date.now() % 200;
let requestCounter = 1;

let testEmail = "";
let testPassword = "";
let userId = "";
let accessToken = "";
let activityIdA = "";
let activityIdB = "";

const t = (
  name: string,
  fn: (ctx: Deno.TestContext) => void | Promise<void>,
) => Deno.test({ name, sanitizeResources: false, sanitizeOps: false }, fn);

async function authedFetch(path: string, init: RequestInit = {}) {
  const requestIp = `10.33.${runSeed}.${(requestCounter++ % 200) + 1}`;
  return await fetch(`${testServer.getBaseUrl()}${path}`, {
    ...init,
    headers: {
      ...(init.headers as Record<string, string> | undefined),
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "X-Forwarded-For": requestIp,
    },
  });
}

t("activity setup — register / verify / login (patient)", async () => {
  await testDb.connect();
  await testServer.start();

  const ts = Date.now();
  testEmail = `me-act-${ts}@example.com`;
  testPassword = "MeActTest!@#123";

  const requestIp = `10.33.${runSeed}.${(requestCounter++ % 200) + 1}`;
  const reg = await fetch(`${testServer.getBaseUrl()}/api/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": requestIp,
    },
    body: JSON.stringify({
      email: testEmail,
      password: testPassword,
      fullName: "Me Activities Test",
      role: "patient",
    }),
  });
  assertEquals(reg.status, 201);

  const verToken = await testDb.getVerificationToken(testEmail);
  assertExists(verToken);
  const verify = await fetch(
    `${testServer.getBaseUrl()}/api/auth/verify-email?token=${encodeURIComponent(verToken!)}`,
  );
  assertEquals(verify.status, 200);

  const userRows = await testDb.query<{ id: string }>(
    `SELECT id::text AS id FROM auth.users WHERE email = $1 LIMIT 1`,
    [testEmail],
  );
  assertEquals(userRows.length, 1);
  userId = userRows[0].id;

  const ip2 = `10.33.${runSeed}.${(requestCounter++ % 200) + 1}`;
  const login = await fetch(`${testServer.getBaseUrl()}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": ip2 },
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });
  assertEquals(login.status, 200);
  const loginData = await login.json();
  accessToken = String(loginData.access_token || "");
  assertExists(accessToken.length > 20);
});

t("GET /api/me/activities — empty list (bootstraps table)", async () => {
  const res = await authedFetch("/api/me/activities?limit=10&offset=0");
  assertEquals(res.status, 200);
  const data = await res.json();
  assertEquals(Array.isArray(data.activities), true);
  assertEquals(data.activities.length, 0);
  assertEquals(data.has_more, false);
});

t("seed two rows + GET returns them newest-first", async () => {
  await testDb.execute(
    `INSERT INTO public.activities (user_id, type, title, description, read, meta)
     VALUES ($1::uuid, 'connection', 'First', 'd1', false, '{}'::jsonb)`,
    [userId],
  );
  const rows = await testDb.query<{ id: string }>(
    `SELECT id::text AS id FROM public.activities WHERE user_id = $1::uuid ORDER BY created_at ASC`,
    [userId],
  );
  activityIdA = rows[0].id;

  await testDb.execute(
    `INSERT INTO public.activities (user_id, type, title, description, read, meta)
     VALUES ($1::uuid, 'alert', 'Second', 'd2', false, '{}'::jsonb)`,
    [userId],
  );
  const rows2 = await testDb.query<{ id: string }>(
    `SELECT id::text AS id FROM public.activities WHERE user_id = $1::uuid ORDER BY created_at DESC`,
    [userId],
  );
  activityIdB = rows2[0].id;

  const res = await authedFetch("/api/me/activities?limit=10&offset=0");
  assertEquals(res.status, 200);
  const data = await res.json();
  assertEquals(data.activities.length, 2);
  assertEquals(data.activities[0].id, activityIdB);
  assertEquals(data.activities[0].title, "Second");
  assertEquals(data.activities[1].title, "First");
});

t("PATCH /api/me/activities/:id — marks one row read", async () => {
  const res = await authedFetch(`/api/me/activities/${activityIdB}`, {
    method: "PATCH",
    body: JSON.stringify({ read: true }),
  });
  assertEquals(res.status, 200);
  const data = await res.json();
  assertEquals(data.activity.read, true);
  assertEquals(data.activity.id, activityIdB);

  const list = await authedFetch("/api/me/activities");
  const j = await list.json();
  const b = j.activities.find((x: { id: string }) => x.id === activityIdB);
  assertEquals(b.read, true);
});

t("POST /api/me/activities/read-all — marks remaining unread rows", async () => {
  const res = await authedFetch("/api/me/activities/read-all", {
    method: "POST",
    body: JSON.stringify({}),
  });
  assertEquals(res.status, 200);

  const list = await authedFetch("/api/me/activities");
  const j = await list.json();
  assertEquals(j.activities.every((x: { read: boolean }) => x.read === true), true);
});

t("activity teardown", async () => {
  await testDb.execute(
    `DELETE FROM public.activities WHERE user_id = $1::uuid`,
    [userId],
  );
  if (testEmail) {
    await testDb.deleteTestUser(testEmail);
  }
  await testServer.stop();
  await testDb.close();
});
