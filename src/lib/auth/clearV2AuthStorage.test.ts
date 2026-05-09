/* @vitest-environment jsdom */
/**
 * Regression test for the "stale tenant headers loop you back to /login" bug.
 *
 * Background: after a DB re-seed (or any account swap on the same browser),
 * the previously stored `mediloop_active_context_v1` points at a tenant /
 * membership pair that no longer belongs to the new user. Every authenticated
 * request through `buildAuthHeaders` then attaches stale
 * `X-Mediloop-Tenant-Id` / `X-Mediloop-Membership-Id` headers, which the
 * backend's `activeContextMiddleware` rejects with 403, triggering hydration
 * to wipe the session and redirect the user to /login. They log in again,
 * the same headers are still there, the cycle repeats.
 *
 * `clearAllV2LocalAuthStorage` must therefore *also* clear the active context
 * key — otherwise the "wipe + retry" recovery path is itself broken.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearAllV2LocalAuthStorage } from "./clearV2AuthStorage";

const ACTIVE_CONTEXT_KEY = "mediloop_active_context_v1";

const ALL_V2_KEYS = [
  "auth_token",
  "mediloop_session_sync",
  "mediloop_v2_user",
  "mediloop_access_token",
  "mediloop_refresh_token",
  "mediloop_user_id",
  "mediloop_tenant_id",
  "mediloop_email",
  "mediloop_role",
  ACTIVE_CONTEXT_KEY,
];

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

describe("clearAllV2LocalAuthStorage", () => {
  it("clears the V2 JWT keys (regression cover)", () => {
    localStorage.setItem("auth_token", "tk");
    localStorage.setItem("mediloop_v2_user", JSON.stringify({ id: "u" }));
    localStorage.setItem("mediloop_session_sync", JSON.stringify({}));

    clearAllV2LocalAuthStorage();

    expect(localStorage.getItem("auth_token")).toBeNull();
    expect(localStorage.getItem("mediloop_v2_user")).toBeNull();
    expect(localStorage.getItem("mediloop_session_sync")).toBeNull();
  });

  it("clears mediloop_active_context_v1 so stale tenant headers don't survive a session wipe", () => {
    localStorage.setItem(
      ACTIVE_CONTEXT_KEY,
      JSON.stringify({
        membershipId: "00000000-0000-4000-8000-000000000001",
        tenantId: "00000000-0000-4000-8000-000000000002",
      }),
    );

    clearAllV2LocalAuthStorage();

    expect(localStorage.getItem(ACTIVE_CONTEXT_KEY)).toBeNull();
  });

  it("is idempotent: calling twice on an empty store is a no-op", () => {
    clearAllV2LocalAuthStorage();
    clearAllV2LocalAuthStorage();

    for (const key of ALL_V2_KEYS) {
      expect(localStorage.getItem(key)).toBeNull();
    }
  });

  it("does NOT touch unrelated localStorage keys", () => {
    localStorage.setItem("selectedCountry", "LU");
    localStorage.setItem("vite-ui-theme", "light");

    clearAllV2LocalAuthStorage();

    expect(localStorage.getItem("selectedCountry")).toBe("LU");
    expect(localStorage.getItem("vite-ui-theme")).toBe("light");
  });
});
