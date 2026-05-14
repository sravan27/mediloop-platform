import {
  assertEquals,
  assertExists,
  assertMatch,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { TestServer } from "../utils/testServer.ts";

const PORT = 8012;
const testServer = new TestServer(PORT);

const t = (
  name: string,
  fn: (ctx: Deno.TestContext) => void | Promise<void>,
) => Deno.test({ name, sanitizeResources: false, sanitizeOps: false }, fn);

t("Request context/fallbacks - setup: start test server", async () => {
  await testServer.start();
});

t("GET /health emits an X-Request-Id response header", async () => {
  const res = await fetch(`${testServer.getBaseUrl()}/health`);
  assertEquals(res.status, 200);
  const requestId = res.headers.get("x-request-id");
  assertExists(requestId);
  assertMatch(
    requestId,
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  );
});

t("GET /health preserves caller-provided X-Request-Id", async () => {
  const supplied = "req-health-preserved-123";
  const res = await fetch(`${testServer.getBaseUrl()}/health`, {
    headers: { "X-Request-Id": supplied },
  });
  assertEquals(res.status, 200);
  assertEquals(res.headers.get("x-request-id"), supplied);
});

t("Unknown route returns JSON 404 with requestId and path", async () => {
  const supplied = "req-404-abc";
  const missingPath = "/health/this-route-does-not-exist";
  const res = await fetch(`${testServer.getBaseUrl()}${missingPath}`, {
    headers: { "X-Request-Id": supplied },
  });
  assertEquals(res.status, 404);
  assertEquals(res.headers.get("content-type")?.includes("application/json"), true);
  assertEquals(res.headers.get("x-request-id"), supplied);

  const data = (await res.json()) as {
    error?: string;
    path?: string;
    requestId?: string;
  };
  assertEquals(data.error, "Not Found");
  assertEquals(data.path, missingPath);
  assertEquals(data.requestId, supplied);
});

t("Request context/fallbacks - teardown: stop test server", async () => {
  await testServer.stop();
});

