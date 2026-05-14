import {
  assert,
  assertEquals,
  assertNotEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  defaultDeliveryTokenLifetimeMs,
  generateDeliveryToken,
  hashDeliveryToken,
  looksLikeDeliveryToken,
  MAX_DELIVERY_TOKEN_LIFETIME_MS,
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

Deno.test("generateDeliveryToken — default lifetime is 14 days (PR 8)", async () => {
  const before = Date.now();
  const result = await generateDeliveryToken();
  const after = Date.now();

  const expiresAt = new Date(result.expiresAt).getTime();
  const fourteenDays = 14 * 24 * 60 * 60 * 1000;
  // Allow ±5s window for execution time.
  assert(expiresAt - before >= fourteenDays - 5000);
  assert(expiresAt - after <= fourteenDays + 5000);
});

Deno.test("generateDeliveryToken — lifetime is capped at 30 days (PR 8)", async () => {
  const huge = 365 * 24 * 60 * 60 * 1000; // 1 year requested
  const before = Date.now();
  const result = await generateDeliveryToken(huge);
  const expiresAt = new Date(result.expiresAt).getTime();
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  assert(expiresAt - before <= thirtyDays + 5000);
  assert(expiresAt - before >= thirtyDays - 5000);
});

Deno.test("defaultDeliveryTokenLifetimeMs — honours DELIVERY_TOKEN_TTL_DAYS env", () => {
  const original = Deno.env.get("DELIVERY_TOKEN_TTL_DAYS");
  try {
    Deno.env.set("DELIVERY_TOKEN_TTL_DAYS", "3");
    assertEquals(defaultDeliveryTokenLifetimeMs(), 3 * 24 * 60 * 60 * 1000);
  } finally {
    if (original == null) Deno.env.delete("DELIVERY_TOKEN_TTL_DAYS");
    else Deno.env.set("DELIVERY_TOKEN_TTL_DAYS", original);
  }
});

Deno.test("defaultDeliveryTokenLifetimeMs — clamps env value at the 30-day cap", () => {
  const original = Deno.env.get("DELIVERY_TOKEN_TTL_DAYS");
  try {
    Deno.env.set("DELIVERY_TOKEN_TTL_DAYS", "365");
    assertEquals(defaultDeliveryTokenLifetimeMs(), MAX_DELIVERY_TOKEN_LIFETIME_MS);
  } finally {
    if (original == null) Deno.env.delete("DELIVERY_TOKEN_TTL_DAYS");
    else Deno.env.set("DELIVERY_TOKEN_TTL_DAYS", original);
  }
});

Deno.test("defaultDeliveryTokenLifetimeMs — falls back to 14 days for invalid env", () => {
  const original = Deno.env.get("DELIVERY_TOKEN_TTL_DAYS");
  try {
    Deno.env.set("DELIVERY_TOKEN_TTL_DAYS", "not-a-number");
    assertEquals(defaultDeliveryTokenLifetimeMs(), 14 * 24 * 60 * 60 * 1000);
  } finally {
    if (original == null) Deno.env.delete("DELIVERY_TOKEN_TTL_DAYS");
    else Deno.env.set("DELIVERY_TOKEN_TTL_DAYS", original);
  }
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
