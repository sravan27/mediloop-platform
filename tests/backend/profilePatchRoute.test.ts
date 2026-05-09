/**
 * Backend integration tests for `PATCH /api/auth/profile` (Slice 7b).
 *
 * Coverage layers:
 *   1. Auth-guard boundary cases — always run; no real user / DB row needed.
 *      Use the embedded TestServer so they pass in CI.
 *   2. Validation cases — require a real verified user (env opt-in via
 *      TEST_VERIFIED_EMAIL + TEST_VERIFIED_PASSWORD), matching the pattern
 *      established by `accountManagement.test.ts`.
 *   3. Happy-path cases — same env opt-in. Restore original full_name and
 *      DOB at the end of each scenario so re-runs stay idempotent.
 *
 * Port 8014 — distinct from professionalAssetsRoutes (8011), authPublicRoutes
 * (8002), emailVerification (8013), and others.
 */

import {
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { TestServer } from "../utils/testServer.ts";

const PORT = 8014;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const testServer = new TestServer(PORT);

const t = (name: string, fn: () => void | Promise<void>) =>
  Deno.test({ name, sanitizeResources: false, sanitizeOps: false }, fn);

interface JsonResponse {
  status: number;
  data: Record<string, unknown>;
}

interface JsonRequestInit {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
}

async function jsonRequest(
  endpoint: string,
  init: JsonRequestInit,
): Promise<JsonResponse> {
  const headers: Record<string, string> = { ...(init.headers ?? {}) };
  if (init.body !== undefined && !("Content-Type" in headers)) {
    headers["Content-Type"] = "application/json";
  }
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method: init.method,
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  let data: Record<string, unknown> = {};
  try {
    data = await response.json();
  } catch {
    /* tolerate empty bodies */
  }
  return { status: response.status, data };
}

async function loginAndGetAccessToken(): Promise<string | null> {
  const email = Deno.env.get("TEST_VERIFIED_EMAIL");
  const password = Deno.env.get("TEST_VERIFIED_PASSWORD");
  if (!email || !password) return null;
  const { status, data } = await jsonRequest("/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
  if (status !== 200 || typeof data.access_token !== "string") {
    return null;
  }
  return data.access_token as string;
}

async function fetchProfile(token: string): Promise<Record<string, unknown>> {
  const { status, data } = await jsonRequest("/api/auth/profile", {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (status !== 200) {
    throw new Error(`GET /api/auth/profile returned ${status}`);
  }
  const profile = (data as { profile?: Record<string, unknown> }).profile;
  if (!profile) {
    throw new Error("GET /api/auth/profile missing `profile` envelope");
  }
  return profile;
}

// ============================================================================
// Setup / teardown
// ============================================================================

t("PATCH profile - setup: start test server", async () => {
  await testServer.start();
});

// ============================================================================
// 1. Auth-guard boundaries (no real user required)
// ============================================================================

t("PATCH /api/auth/profile without Bearer returns 401", async () => {
  const { status, data } = await jsonRequest("/api/auth/profile", {
    method: "PATCH",
    body: { full_name: "Anything" },
  });
  assertEquals(status, 401);
  const msg = (data.error as string | undefined) ??
    (data.message as string | undefined);
  assertExists(msg);
});

t("PATCH /api/auth/profile with malformed Bearer returns 401", async () => {
  const { status, data } = await jsonRequest("/api/auth/profile", {
    method: "PATCH",
    headers: { Authorization: "Bearer not-a-real-jwt" },
    body: { full_name: "Anything" },
  });
  assertEquals(status, 401);
  const msg = (data.error as string | undefined) ??
    (data.message as string | undefined);
  assertExists(msg);
});

// ============================================================================
// 2. Validation cases (require verified user; auto-skip otherwise)
// ============================================================================

const skipNotice =
  "  ⚠️  Skipping — set TEST_VERIFIED_EMAIL + TEST_VERIFIED_PASSWORD";

t("PATCH profile rejects invalid date_of_birth format with 400", async () => {
  const token = await loginAndGetAccessToken();
  if (!token) {
    console.log(skipNotice);
    return;
  }
  const { status, data } = await jsonRequest("/api/auth/profile", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: { date_of_birth: "1990-1-1" },
  });
  assertEquals(status, 400);
  assertExists(data.error);
});

t("PATCH profile rejects future date_of_birth with 400", async () => {
  const token = await loginAndGetAccessToken();
  if (!token) {
    console.log(skipNotice);
    return;
  }
  const future = new Date();
  future.setUTCFullYear(future.getUTCFullYear() + 1);
  const isoDate = future.toISOString().slice(0, 10);
  const { status, data } = await jsonRequest("/api/auth/profile", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: { date_of_birth: isoDate },
  });
  assertEquals(status, 400);
  assertExists(data.error);
});

t("PATCH profile rejects pre-1900 date_of_birth with 400", async () => {
  const token = await loginAndGetAccessToken();
  if (!token) {
    console.log(skipNotice);
    return;
  }
  const { status, data } = await jsonRequest("/api/auth/profile", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: { date_of_birth: "1850-05-09" },
  });
  assertEquals(status, 400);
  assertExists(data.error);
});

t("PATCH profile rejects non-string full_name with 400", async () => {
  const token = await loginAndGetAccessToken();
  if (!token) {
    console.log(skipNotice);
    return;
  }
  const { status, data } = await jsonRequest("/api/auth/profile", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: { full_name: 12345 },
  });
  assertEquals(status, 400);
  assertExists(data.error);
});

t("PATCH profile rejects empty body with 400 (no updatable fields)", async () => {
  const token = await loginAndGetAccessToken();
  if (!token) {
    console.log(skipNotice);
    return;
  }
  const { status, data } = await jsonRequest("/api/auth/profile", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: {},
  });
  assertEquals(status, 400);
  assertExists(data.error);
});

// ============================================================================
// 3. Happy path (require verified user; idempotent — restore original values)
// ============================================================================

t("PATCH profile updates full_name and returns profile + permissions", async () => {
  const token = await loginAndGetAccessToken();
  if (!token) {
    console.log(skipNotice);
    return;
  }
  const before = await fetchProfile(token);
  const originalFullName = (before.full_name as string | undefined) ?? "";

  const probeName = `${originalFullName} (Slice7b probe)`.slice(0, 200);
  const { status, data } = await jsonRequest("/api/auth/profile", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: { full_name: probeName },
  });
  assertEquals(status, 200);

  const profile = (data as { profile?: Record<string, unknown> }).profile;
  const permissions =
    (data as { permissions?: unknown }).permissions as unknown[] | undefined;
  assertExists(profile);
  assertExists(permissions);
  assertEquals(profile?.full_name, probeName);

  // Restore original to keep this test idempotent across runs.
  if (originalFullName) {
    const restore = await jsonRequest("/api/auth/profile", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}` },
      body: { full_name: originalFullName },
    });
    assertEquals(restore.status, 200);
  }
});

t("PATCH profile updates date_of_birth and accepts null to clear", async () => {
  const token = await loginAndGetAccessToken();
  if (!token) {
    console.log(skipNotice);
    return;
  }
  const before = await fetchProfile(token);
  const originalDob = (before.date_of_birth as string | null | undefined) ??
    null;

  const set = await jsonRequest("/api/auth/profile", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: { date_of_birth: "1990-01-15" },
  });
  assertEquals(set.status, 200);
  const setProfile = (set.data as { profile?: Record<string, unknown> })
    .profile;
  assertExists(setProfile);
  assertEquals(setProfile?.date_of_birth, "1990-01-15");

  const cleared = await jsonRequest("/api/auth/profile", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: { date_of_birth: null },
  });
  assertEquals(cleared.status, 200);
  const clearedProfile =
    (cleared.data as { profile?: Record<string, unknown> }).profile;
  assertExists(clearedProfile);
  assertEquals(clearedProfile?.date_of_birth ?? null, null);

  // Restore original DOB if there was one.
  if (originalDob) {
    const restore = await jsonRequest("/api/auth/profile", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}` },
      body: { date_of_birth: originalDob },
    });
    assertEquals(restore.status, 200);
  }
});

t("PATCH profile updates CNS fields and accepts null to clear", async () => {
  const token = await loginAndGetAccessToken();
  if (!token) {
    console.log(skipNotice);
    return;
  }
  const before = await fetchProfile(token);
  const originalCnsNumber =
    (before.cns_number as string | null | undefined) ?? null;
  const originalCnsFront =
    (before.cns_card_front as string | null | undefined) ?? null;
  const originalCnsBack =
    (before.cns_card_back as string | null | undefined) ?? null;

  const probeCns = "1234567890123";
  const probeFront = "https://example.test/cns-front.png";
  const probeBack = "https://example.test/cns-back.png";

  const set = await jsonRequest("/api/auth/profile", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: {
      cns_number: probeCns,
      cns_card_front_url: probeFront,
      cns_card_back_url: probeBack,
    },
  });
  assertEquals(set.status, 200);
  const setProfile = (set.data as { profile?: Record<string, unknown> })
    .profile;
  assertExists(setProfile);
  assertEquals(setProfile?.cns_number, probeCns);
  assertEquals(setProfile?.cns_card_front, probeFront);
  assertEquals(setProfile?.cns_card_back, probeBack);

  // Restore originals so re-runs are idempotent.
  const restore = await jsonRequest("/api/auth/profile", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: {
      cns_number: originalCnsNumber,
      cns_card_front_url: originalCnsFront,
      cns_card_back_url: originalCnsBack,
    },
  });
  assertEquals(restore.status, 200);
});

// ============================================================================
// Teardown
// ============================================================================

t("PATCH profile - teardown: stop test server", async () => {
  await testServer.stop();
});
