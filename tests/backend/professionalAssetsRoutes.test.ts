/**
 * Auth guards on /api/auth/professional-assets (no DB/R2 required for these).
 * Full upload/delete flow needs R2 + DB + a doctor/pharmacist JWT and is best covered manually
 * or with env-scoped integration (see run-backend-tests-no-email).
 *
 * Port 8011 — avoids overlap with authPublicRoutes (8002) and consultations (8010).
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { TestServer } from "../utils/testServer.ts";

const PORT = 8011;
const testServer = new TestServer(PORT);

const pa = (
  name: string,
  fn: (t: Deno.TestContext) => void | Promise<void>,
) => Deno.test({ name, sanitizeResources: false, sanitizeOps: false }, fn);

pa("Professional assets - setup: start test server", async () => {
  await testServer.start();
});

pa("POST /api/auth/professional-assets without Bearer returns 401", async () => {
  const res = await fetch(
    `${testServer.getBaseUrl()}/api/auth/professional-assets`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assetType: "stamp",
        contentType: "image/png",
        dataBase64: "dGVzdA==", // "test" base64
      }),
    },
  );
  assertEquals(res.status, 401);
  const data = (await res.json()) as { message?: string; error?: string };
  assertEquals(
    data.message || data.error,
    "Authorization header required",
  );
});

pa("POST /api/auth/professional-assets/presign without Bearer returns 401", async () => {
  const res = await fetch(
    `${testServer.getBaseUrl()}/api/auth/professional-assets/presign`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assetType: "signature",
        contentType: "image/png",
      }),
    },
  );
  assertEquals(res.status, 401);
  const data = (await res.json()) as { message?: string; error?: string };
  assertEquals(
    data.message || data.error,
    "Authorization header required",
  );
});

pa("DELETE /api/auth/professional-assets without Bearer returns 401", async () => {
  const u = new URL(
    `${testServer.getBaseUrl()}/api/auth/professional-assets`,
  );
  u.searchParams.set("assetType", "stamp");
  const res = await fetch(u.toString(), { method: "DELETE" });
  assertEquals(res.status, 401);
  const data = (await res.json()) as { message?: string; error?: string };
  assertEquals(
    data.message || data.error,
    "Authorization header required",
  );
});

pa("GET /api/auth/profile without Bearer returns 401", async () => {
  const res = await fetch(`${testServer.getBaseUrl()}/api/auth/profile`);
  assertEquals(res.status, 401);
  const data = (await res.json()) as { message?: string; error?: string };
  assertEquals(
    data.message || data.error,
    "Authorization header required",
  );
});

pa("GET /api/auth/profile with invalid Bearer returns 401", async () => {
  const res = await fetch(`${testServer.getBaseUrl()}/api/auth/profile`, {
    headers: {
      Authorization: "Bearer not-a-real-token",
    },
  });
  assertEquals(res.status, 401);
  const data = (await res.json()) as { error?: unknown };
  // Guardrail: reject invalid bearer with a structured JSON response.
  assertEquals(typeof data, "object");
  assertEquals(data !== null, true);
});

pa("Professional assets - teardown: stop test server", async () => {
  await testServer.stop();
});
