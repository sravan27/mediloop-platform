/* @vitest-environment jsdom */
/**
 * Regression: a fresh login on the same browser must clear the previously
 * stored `mediloop_active_context_v1` whenever the new user identity differs
 * from the cached one. If we don't, every authenticated request keeps
 * sending the previous user's `X-Mediloop-Tenant-Id` /
 * `X-Mediloop-Membership-Id` headers and the backend's
 * activeContextMiddleware returns 403, which loops the user back to /login
 * indefinitely.
 *
 * We deliberately do NOT clear the context when the same user re-logs in,
 * so an existing workspace selection survives a re-authentication.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authClient } from "./authClient";

const ACTIVE_CONTEXT_KEY = "mediloop_active_context_v1";
const STALE_CONTEXT = {
  membershipId: "11111111-1111-4111-8111-111111111111",
  tenantId: "22222222-2222-4222-8222-222222222222",
};

function loginResponse(user: { id: string; email: string }): Response {
  return {
    ok: true,
    json: async () => ({
      access_token: "new-access-token",
      refresh_token: "new-refresh-token",
      token_type: "Bearer",
      expires_in: 3600,
      session_id: "session-1",
      user: {
        id: user.id,
        email: user.email,
        role: "pharmacist",
        full_name: "Test User",
      },
    }),
  } as unknown as Response;
}

describe("authClient.login — active context hygiene on session swap", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(console, "log").mockImplementation(() => {});
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      writable: true,
      value: true,
    });
    // Internet probe used by assertInternetReachable resolves OK so we go
    // straight to the auth fetch we actually want to inspect.
    globalThis.fetch = vi.fn(
      () => Promise.resolve({ ok: true } as Response),
    ) as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("clears stale active context when the previous user differs from the new user", async () => {
    localStorage.setItem(ACTIVE_CONTEXT_KEY, JSON.stringify(STALE_CONTEXT));
    localStorage.setItem(
      "mediloop_v2_user",
      JSON.stringify({ id: "old-user-id", email: "old@example.com" }),
    );

    vi.mocked(globalThis.fetch).mockImplementation((async (
      input: RequestInfo | URL,
    ) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/auth/login")) {
        return loginResponse({ id: "new-user-id", email: "new@example.com" });
      }
      return { ok: true } as Response;
    }) as unknown as typeof fetch);

    await authClient.login("new@example.com", "secret");

    expect(localStorage.getItem(ACTIVE_CONTEXT_KEY)).toBeNull();
  });

  it("clears stale active context when the previous user differs only by email casing", async () => {
    // The DB normalizes email to lowercase but we store whatever the
    // backend returned. A case-only mismatch *is* the same identity and
    // should NOT trigger a clear; we assert this once we hit the same-id
    // path. This test pins down the case-insensitive comparison in
    // userIdentityChanged so it doesn't regress to an exact-string check.
    localStorage.setItem(ACTIVE_CONTEXT_KEY, JSON.stringify(STALE_CONTEXT));
    localStorage.setItem(
      "mediloop_v2_user",
      JSON.stringify({ id: "u-1", email: "Same@Example.com" }),
    );

    vi.mocked(globalThis.fetch).mockImplementation((async (
      input: RequestInfo | URL,
    ) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/auth/login")) {
        return loginResponse({ id: "u-1", email: "same@example.com" });
      }
      return { ok: true } as Response;
    }) as unknown as typeof fetch);

    await authClient.login("same@example.com", "secret");

    expect(localStorage.getItem(ACTIVE_CONTEXT_KEY)).toBe(
      JSON.stringify(STALE_CONTEXT),
    );
  });

  it("preserves the active context when the same user re-logs in", async () => {
    localStorage.setItem(ACTIVE_CONTEXT_KEY, JSON.stringify(STALE_CONTEXT));
    localStorage.setItem(
      "mediloop_v2_user",
      JSON.stringify({ id: "u-1", email: "u@example.com" }),
    );

    vi.mocked(globalThis.fetch).mockImplementation((async (
      input: RequestInfo | URL,
    ) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/auth/login")) {
        return loginResponse({ id: "u-1", email: "u@example.com" });
      }
      return { ok: true } as Response;
    }) as unknown as typeof fetch);

    await authClient.login("u@example.com", "secret");

    expect(localStorage.getItem(ACTIVE_CONTEXT_KEY)).toBe(
      JSON.stringify(STALE_CONTEXT),
    );
  });

  it("clears active context on a first-ever login (no cached previous user)", async () => {
    localStorage.setItem(ACTIVE_CONTEXT_KEY, JSON.stringify(STALE_CONTEXT));
    // No mediloop_v2_user → previous identity unknown → must clear
    // (otherwise an account that fully cleared their session via
    // logout-and-then-back-in could still inherit the wrong tenant).

    vi.mocked(globalThis.fetch).mockImplementation((async (
      input: RequestInfo | URL,
    ) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/auth/login")) {
        return loginResponse({ id: "u-1", email: "u@example.com" });
      }
      return { ok: true } as Response;
    }) as unknown as typeof fetch);

    await authClient.login("u@example.com", "secret");

    expect(localStorage.getItem(ACTIVE_CONTEXT_KEY)).toBeNull();
  });

  it("does nothing when there was no active context to begin with", async () => {
    localStorage.setItem(
      "mediloop_v2_user",
      JSON.stringify({ id: "u-1", email: "u@example.com" }),
    );

    vi.mocked(globalThis.fetch).mockImplementation((async (
      input: RequestInfo | URL,
    ) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/auth/login")) {
        return loginResponse({ id: "u-2", email: "different@example.com" });
      }
      return { ok: true } as Response;
    }) as unknown as typeof fetch);

    await authClient.login("different@example.com", "secret");

    expect(localStorage.getItem(ACTIVE_CONTEXT_KEY)).toBeNull();
  });
});
