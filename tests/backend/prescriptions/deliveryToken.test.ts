import {
  assert,
  assertEquals,
  assertNotEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  generateDeliveryToken,
  hashDeliveryToken,
  looksLikeDeliveryToken,
} from "../../../backend/modules/prescriptions/delivery/deliveryToken.ts";

// No postgresService usage here, so we don't need sanitizeResources/Ops opt-out.

Deno.test("generateDeliveryToken — produces 'mlp-' prefixed base64url token", async () => {
  const result = await generateDeliveryToken();
  assert(result.token.startsWith("mlp-"));
  // base64url(32 bytes) = 43 chars → total 47
  assertEquals(result.token.length, 47);
  // base64url alphabet = A–Z a–z 0–9 - _ , and no padding
  const body = result.token.slice(4);
  assertEquals(/^[A-Za-z0-9_-]+$/.test(body), true);
});

Deno.test("generateDeliveryToken — hash is deterministic SHA-256 hex of the token", async () => {
  const result = await generateDeliveryToken();
  assertEquals(result.tokenHash.length, 64);
  assertEquals(/^[0-9a-f]{64}$/.test(result.tokenHash), true);

  const rehashed = await hashDeliveryToken(result.token);
  assertEquals(rehashed, result.tokenHash);
});

Deno.test("generateDeliveryToken — two calls produce different tokens & hashes", async () => {
  const a = await generateDeliveryToken();
  const b = await generateDeliveryToken();
  assertNotEquals(a.token, b.token);
  assertNotEquals(a.tokenHash, b.tokenHash);
});

Deno.test("generateDeliveryToken — expiry defaults to ~24h", async () => {
  const before = Date.now();
  const result = await generateDeliveryToken();
  const after = Date.now();

  const expiresAt = new Date(result.expiresAt).getTime();
  // 24h = 86_400_000 ms; allow ±5s window.
  assert(expiresAt - before >= 24 * 60 * 60 * 1000 - 5000);
  assert(expiresAt - after <= 24 * 60 * 60 * 1000 + 5000);
});

Deno.test("generateDeliveryToken — lifetime is capped at 7 days", async () => {
  const huge = 30 * 24 * 60 * 60 * 1000; // 30 days requested
  const before = Date.now();
  const result = await generateDeliveryToken(huge);
  const expiresAt = new Date(result.expiresAt).getTime();
  const sevenDays = 7 * 24 * 60 * 60 * 1000;
  // Should be capped at ~7 days, not the full 30.
  assert(expiresAt - before <= sevenDays + 5000);
  assert(expiresAt - before >= sevenDays - 5000);
});

Deno.test("generateDeliveryToken — rejects non-positive lifetime", async () => {
  await assertRejects(() => generateDeliveryToken(0), Error, "positive");
  await assertRejects(() => generateDeliveryToken(-1), Error, "positive");
});

Deno.test("looksLikeDeliveryToken — accepts our tokens, rejects everything else", async () => {
  const ours = await generateDeliveryToken();
  assertEquals(looksLikeDeliveryToken(ours.token), true);
  assertEquals(looksLikeDeliveryToken("nope"), false);
  assertEquals(looksLikeDeliveryToken("mlp-short"), false);
  assertEquals(looksLikeDeliveryToken("other-prefix-" + ours.token.slice(4)), false);
});
