import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { TestServer } from "../utils/testServer.ts";
import { TestDb } from "../utils/testDb.ts";

const PORT = 8015;
const testServer = new TestServer(PORT);
const testDb = new TestDb();
let testEmail = "";
let accessToken = "";

const rl = (
  name: string,
  fn: (ctx: Deno.TestContext) => void | Promise<void>,
) => Deno.test({ name, sanitizeResources: false, sanitizeOps: false }, fn);

rl("Rate limiting - setup notifications limiter test server", async () => {
  Deno.env.set("RATELIMIT_NOTIFICATIONS_WRITE_MAX", "3");
  Deno.env.set("RATELIMIT_NOTIFICATIONS_WRITE_WINDOW_MS", "60000");
  await testDb.connect();
  await testServer.start();
});

rl("Rate limiting - setup authenticated user", async () => {
  const ts = Date.now();
  testEmail = `rate-limit-notif-${ts}@example.com`;
  const password = "RateLimit123!@#";
  const base = testServer.getBaseUrl();
  const requestIp = "10.99.10.10";

  const reg = await fetch(`${base}/api/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": requestIp,
    },
    body: JSON.stringify({
      email: testEmail,
      password,
      fullName: "Rate Limit User",
      role: "patient",
    }),
  });
  assertEquals(reg.status, 201);

  const token = await testDb.getVerificationToken(testEmail);
  assert(token, "expected verification token");

  const verify = await fetch(`${base}/api/auth/verify-email?token=${encodeURIComponent(token!)}`, {
    method: "GET",
    headers: { "X-Forwarded-For": requestIp },
  });
  assertEquals(verify.status, 200);

  const login = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": requestIp,
    },
    body: JSON.stringify({ email: testEmail, password }),
  });
  assertEquals(login.status, 200);
  const loginData = await login.json();
  accessToken = String(loginData.access_token || "");
  assert(accessToken.length > 20, "expected auth token");
});

rl("Rate limiting - notifications write endpoint returns 429 after limit", async () => {
  const base = `${testServer.getBaseUrl()}/api/notifications/mark-read`;
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${accessToken}`,
    "X-Forwarded-For": "10.99.10.10",
  };

  for (let i = 0; i < 3; i++) {
    const res = await fetch(base, {
      method: "POST",
      headers,
      body: JSON.stringify({ notificationId: "" }),
    });
    // Validation error until limiter threshold is reached.
    assertEquals(res.status, 400);
  }

  const blocked = await fetch(base, {
    method: "POST",
    headers,
    body: JSON.stringify({ notificationId: "" }),
  });
  assertEquals(blocked.status, 429);
  const payload = await blocked.json();
  assert(String(payload.error || "").toLowerCase().includes("too many"));
});

rl("Rate limiting - teardown notifications limiter test server", async () => {
  if (testEmail) {
    await testDb.deleteTestUser(testEmail);
  }
  await testServer.stop();
  await testDb.close();
  Deno.env.delete("RATELIMIT_NOTIFICATIONS_WRITE_MAX");
  Deno.env.delete("RATELIMIT_NOTIFICATIONS_WRITE_WINDOW_MS");
});
