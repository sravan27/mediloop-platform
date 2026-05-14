import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { TestServer } from "../utils/testServer.ts";

const PORT = 8016;
const testServer = new TestServer(PORT);

const ctest = (
  name: string,
  fn: (ctx: Deno.TestContext) => void | Promise<void>,
) => Deno.test({ name, sanitizeResources: false, sanitizeOps: false }, fn);

ctest("Public GET cache - setup server", async () => {
  Deno.env.set("PUBLIC_GET_CACHE_ENABLED", "1");
  Deno.env.set("PUBLIC_GET_CACHE_TTL_MS", "60000");
  await testServer.start();
});

ctest("Public GET cache - health endpoint sets MISS then HIT", async () => {
  const url = `${testServer.getBaseUrl()}/health?cache_case=miss_then_hit`;
  const first = await fetch(url);
  assertEquals(first.status, 200);
  assertEquals(first.headers.get("x-public-cache"), "MISS");

  const second = await fetch(url);
  assertEquals(second.status, 200);
  assertEquals(second.headers.get("x-public-cache"), "HIT");
});

ctest("Public GET cache - bypass when Authorization header is present", async () => {
  const res = await fetch(`${testServer.getBaseUrl()}/health`, {
    headers: { Authorization: "Bearer fake-token" },
  });
  assertEquals(res.status, 200);
  assertEquals(res.headers.get("x-public-cache"), null);
});

ctest("Public GET cache - teardown server", async () => {
  await testServer.stop();
  Deno.env.delete("PUBLIC_GET_CACHE_ENABLED");
  Deno.env.delete("PUBLIC_GET_CACHE_TTL_MS");
});

