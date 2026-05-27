/**
 * Backend Account Management Tests (Slice 8)
 *
 * Exercises the two new JWT-protected endpoints:
 *   POST   /api/auth/change-password
 *   DELETE /api/auth/me
 *
 * These tests are integration tests against a running backend (default
 * `http://localhost:8000`, override with `API_URL`). Like the rest of
 * `tests/backend/`, they hit real HTTP and rely on the route-wiring + JWT
 * pipeline, NOT on mocked dependencies.
 *
 * Happy-path tests need a real verified user with a JWT. We follow the same
 * convention as `login.test.ts`: they auto-skip unless
 *   TEST_VERIFIED_EMAIL + TEST_VERIFIED_PASSWORD
 * are exported. This keeps CI green while still allowing local end-to-end runs.
 */

import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";

const BASE_URL = Deno.env.get("API_URL") || "http://localhost:8000";
const runSeed = Date.now() % 200;
let requestCounter = 1;

interface MakeRequestOptions {
  method?: "POST" | "DELETE";
  body?: Record<string, unknown>;
  authorization?: string | null;
}

async function makeRequest(
  endpoint: string,
  { method = "POST", body, authorization }: MakeRequestOptions = {},
) {
  const requestIp = `10.24.${runSeed}.${(requestCounter++ % 200) + 1}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Forwarded-For": requestIp,
  };
  if (authorization !== null && authorization !== undefined) {
    headers["Authorization"] = authorization;
  }
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  // Some 4xx responses are still JSON; tolerate empty bodies just in case.
  let data: Record<string, unknown> = {};
  try {
    data = await response.json();
  } catch {
    /* no body */
  }
  return { response, data };
}

async function loginAndGetAccessToken(): Promise<string | null> {
  const email = Deno.env.get("TEST_VERIFIED_EMAIL");
  const password = Deno.env.get("TEST_VERIFIED_PASSWORD");
  if (!email || !password) return null;
  const { response, data } = await makeRequest("/api/auth/login", {
    body: { email, password },
  });
  if (response.status !== 200 || typeof data.access_token !== "string") {
    return null;
  }
  return data.access_token;
}

// ============================================================================
// change-password — boundary cases (no real user required)
// ============================================================================

/**
 * NOTE on response-body shape for these boundary cases.
 *
 * Two layers can reject an unauthenticated request:
 *   1. The central `authMiddleware` (in `main.ts`, before route dispatch)
 *      replies with `{ message: "Authorization header required" | "Invalid or
 *      expired token" }`.
 *   2. The route's own `authorizeFromBearer` helper (defense in depth)
 *      replies with `{ error: ... }`.
 *
 * In production the central middleware short-circuits first, so callers see
 * `{ message: ... }`. We accept either shape so the test stays correct
 * whether the central middleware is present, bypassed in CI, or replaced by
 * the route-local check.
 */function getRejectionMessage(data: Record<string, unknown>): string | undefined {
  if (typeof data.error === "string") return data.error;
  if (typeof data.message === "string") return data.message;
  return undefined;
}

Deno.test(
  "change-password — missing Authorization header is rejected (401)",
  async () => {
    const { response, data } = await makeRequest("/api/auth/change-password", {
      body: { currentPassword: "Whatever123!@#", newPassword: "Another456!@#" },
      authorization: null,
    });
    assertEquals(response.status, 401);
    assertExists(getRejectionMessage(data));
  },
);

Deno.test(
  "change-password — malformed Bearer token is rejected (401)",
  async () => {
    const { response, data } = await makeRequest("/api/auth/change-password", {
      body: { currentPassword: "Whatever123!@#", newPassword: "Another456!@#" },
      authorization: "Bearer not-a-real-jwt",
    });
    assertEquals(response.status, 401);
    assertExists(getRejectionMessage(data));
  },
);

// ============================================================================
// delete-account — boundary cases (no real user required)
// ============================================================================

Deno.test(
  "delete-account — missing Authorization header is rejected (401)",
  async () => {
    const { response, data } = await makeRequest("/api/auth/me", {
      method: "DELETE",
      authorization: null,
    });
    assertEquals(response.status, 401);
    assertExists(getRejectionMessage(data));
  },
);

Deno.test(
  "delete-account — malformed Bearer token is rejected (401)",
  async () => {
    const { response, data } = await makeRequest("/api/auth/me", {
      method: "DELETE",
      authorization: "Bearer obviously-not-a-jwt",
    });
    assertEquals(response.status, 401);
    assertExists(getRejectionMessage(data));
  },
);

// ============================================================================
// change-password — input validation (requires a real JWT, opt-in via env)
// ============================================================================

Deno.test(
  "change-password — missing fields rejected with 400 (verified user)",
  async () => {
    const token = await loginAndGetAccessToken();
    if (!token) {
      console.log(
        "  ⚠️  Skipping — set TEST_VERIFIED_EMAIL + TEST_VERIFIED_PASSWORD",
      );
      return;
    }
    const { response, data } = await makeRequest("/api/auth/change-password", {
      body: { currentPassword: "Whatever123!@#" }, // no newPassword
      authorization: `Bearer ${token}`,
    });
    assertEquals(response.status, 400);
    assertExists(data.error);
  },
);

Deno.test(
  "change-password — weak new password rejected with 400 (verified user)",
  async () => {
    const token = await loginAndGetAccessToken();
    if (!token) {
      console.log(
        "  ⚠️  Skipping — set TEST_VERIFIED_EMAIL + TEST_VERIFIED_PASSWORD",
      );
      return;
    }
    const { response, data } = await makeRequest("/api/auth/change-password", {
      body: {
        currentPassword: Deno.env.get("TEST_VERIFIED_PASSWORD"),
        newPassword: "weak", // fails strength policy
      },
      authorization: `Bearer ${token}`,
    });
    assertEquals(response.status, 400);
    assertExists(data.error);
    // The route surfaces per-rule errors via `details` on weak passwords.
    if (Array.isArray(data.details)) {
      assert(
        data.details.length > 0,
        "Weak-password response should list the failed strength rules",
      );
    }
  },
);

Deno.test(
  "change-password — same as current rejected with 400 (verified user)",
  async () => {
    const token = await loginAndGetAccessToken();
    const password = Deno.env.get("TEST_VERIFIED_PASSWORD");
    if (!token || !password) {
      console.log(
        "  ⚠️  Skipping — set TEST_VERIFIED_EMAIL + TEST_VERIFIED_PASSWORD",
      );
      return;
    }
    const { response, data } = await makeRequest("/api/auth/change-password", {
      body: {
        currentPassword: password,
        newPassword: password, // identical
      },
      authorization: `Bearer ${token}`,
    });
    assertEquals(response.status, 400);
    assertExists(data.error);
  },
);

Deno.test(
  "change-password — wrong current password rejected with 401 (verified user)",
  async () => {
    const token = await loginAndGetAccessToken();
    if (!token) {
      console.log(
        "  ⚠️  Skipping — set TEST_VERIFIED_EMAIL + TEST_VERIFIED_PASSWORD",
      );
      return;
    }
    const { response, data } = await makeRequest("/api/auth/change-password", {
      body: {
        currentPassword: "DefinitelyNotMyPassword123!@#",
        newPassword: "BrandNewSecret456!@#",
      },
      authorization: `Bearer ${token}`,
    });
    assertEquals(response.status, 401);
    assertExists(data.error);
  },
);
