/* @vitest-environment jsdom */
/**
 * Regression: login/register must normalize the backend response so that
 * `role`, `full_name`, `tenant_id` and `email_verified` survive the round-trip
 * through `mediloop_v2_user` in localStorage. If they don't, the cold-start
 * bootstrap in `readBootstrapProfileFromV2Storage` falls back to "patient" and
 * a doctor (or any non-patient) ends up logged in as a patient — the bug we
 * shipped on the restore branch and want pinned down here.
 *
 * What we explicitly assert:
 *   - `data.user` contains BOTH `fullName` (legacy camelCase) AND `full_name`
 *     (canonical) so consumers on either spelling work.
 *   - `data.user.role`, `data.user.tenant_id`, `data.user.email_verified` are
 *     copied verbatim from the backend payload.
 *   - The `mediloop_v2_user` JSON we store in localStorage carries `role` so
 *     the next page load can rebuild the right profile shell.
 *   - When the persisted user object is fed back into
 *     `readBootstrapProfileFromV2Storage`, the role is preserved (i.e. NOT
 *     defaulted to "patient").
 *
 * If `normalizeBackendResponse` ever drops one of these fields again the
 * `mediloop_v2_user.role` assertion will fail, which is the exact symptom of
 * the production bug.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authClientV2 } from "./authClientV2";
import { readBootstrapProfileFromV2Storage } from "./auth/bootstrapV2Profile";
import { V2_SESSION_STORAGE_KEYS } from "./auth/v2SessionStorage";

interface BackendUserShape {
  id: string;
  email: string;
  full_name: string;
  role: string;
  tenant_id?: string;
  email_verified?: boolean;
}

function backendLoginResponse(user: BackendUserShape): Response {
  return {
    ok: true,
    json: async () => ({
      access_token: "stub-access-token",
      token_type: "Bearer",
      expires_in: 3600,
      session_id: "session-1",
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
      user,
    }),
  } as unknown as Response;
}

describe("authClientV2 — normalizeBackendResponse payload shape", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    globalThis.fetch = vi.fn(
      () => Promise.resolve({ ok: true } as Response),
    ) as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("login() returns role/full_name/tenant_id/email_verified on data.user", async () => {
    vi.mocked(globalThis.fetch).mockImplementation((async (
      input: RequestInfo | URL,
    ) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/auth/login")) {
        return backendLoginResponse({
          id: "u-doc-1",
          email: "doc@example.com",
          full_name: "Dr. House",
          role: "doctor",
          tenant_id: "t-cabinet-1",
          email_verified: true,
        });
      }
      return { ok: true } as Response;
    }) as unknown as typeof fetch);

    const out = await authClientV2.login("doc@example.com", "secret");

    expect(out.success).toBe(true);
    expect(out.data?.accessToken).toBe("stub-access-token");
    expect(out.data?.refreshToken).toBe("stub-access-token");
    expect(out.data?.user).toMatchObject({
      id: "u-doc-1",
      email: "doc@example.com",
      // Both spellings must be present — see header comment.
      fullName: "Dr. House",
      full_name: "Dr. House",
      role: "doctor",
      tenant_id: "t-cabinet-1",
      email_verified: true,
    });
  });

  it("login() persists role/full_name/tenant_id/email_verified to mediloop_v2_user", async () => {
    vi.mocked(globalThis.fetch).mockImplementation((async (
      input: RequestInfo | URL,
    ) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/auth/login")) {
        return backendLoginResponse({
          id: "u-doc-2",
          email: "doc2@example.com",
          full_name: "Dr. Wilson",
          role: "doctor",
          tenant_id: "t-cabinet-2",
          email_verified: true,
        });
      }
      return { ok: true } as Response;
    }) as unknown as typeof fetch);

    await authClientV2.login("doc2@example.com", "secret");

    const raw = localStorage.getItem("mediloop_v2_user");
    expect(raw).not.toBeNull();
    const stored = JSON.parse(raw!);
    expect(stored).toMatchObject({
      id: "u-doc-2",
      email: "doc2@example.com",
      role: "doctor",
      full_name: "Dr. Wilson",
      fullName: "Dr. Wilson",
      tenant_id: "t-cabinet-2",
      email_verified: true,
    });

    // Sanity check: the V2 session keys also carry the canonical token + id.
    expect(localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN)).toBe(
      "stub-access-token",
    );
    expect(localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID)).toBe(
      "u-doc-2",
    );
  });

  it("bootstrap profile after login() recovers the role (no silent 'patient' fallback)", async () => {
    vi.mocked(globalThis.fetch).mockImplementation((async (
      input: RequestInfo | URL,
    ) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/auth/login")) {
        return backendLoginResponse({
          id: "u-doc-3",
          email: "doc3@example.com",
          full_name: "Dr. Cuddy",
          role: "doctor",
        });
      }
      return { ok: true } as Response;
    }) as unknown as typeof fetch);

    await authClientV2.login("doc3@example.com", "secret");

    const bootstrap = readBootstrapProfileFromV2Storage("u-doc-3");
    expect(bootstrap).not.toBeNull();
    expect(bootstrap!.profile.role).toBe("doctor");
    expect(bootstrap!.profile.has_dashboard).toBe(true);
    expect(bootstrap!.profile.dashboard_route).toBe("/doctor/dashboard");
    expect(bootstrap!.profile.full_name).toBe("Dr. Cuddy");
  });

  it("register() applies the same normalization as login() (pharmacist)", async () => {
    vi.mocked(globalThis.fetch).mockImplementation((async (
      input: RequestInfo | URL,
    ) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/auth/register")) {
        return backendLoginResponse({
          id: "u-pharma-1",
          email: "pharma@example.com",
          full_name: "Pharma Cist",
          role: "pharmacist",
          tenant_id: "t-pharm-1",
          email_verified: false,
        });
      }
      return { ok: true } as Response;
    }) as unknown as typeof fetch);

    const out = await authClientV2.register({
      email: "pharma@example.com",
      password: "secret",
      fullName: "Pharma Cist",
    });

    expect(out.data?.user?.role).toBe("pharmacist");
    expect(out.data?.user?.full_name).toBe("Pharma Cist");
    expect(out.data?.user?.tenant_id).toBe("t-pharm-1");
    expect(out.data?.user?.email_verified).toBe(false);

    const stored = JSON.parse(localStorage.getItem("mediloop_v2_user")!);
    expect(stored.role).toBe("pharmacist");
    expect(stored.tenant_id).toBe("t-pharm-1");

    const bootstrap = readBootstrapProfileFromV2Storage("u-pharma-1");
    expect(bootstrap!.profile.role).toBe("pharmacist");
    expect(bootstrap!.profile.dashboard_route).toBe("/pharmacy/dashboard");
  });

  it("preserves role even when backend omits optional tenant_id/email_verified", async () => {
    vi.mocked(globalThis.fetch).mockImplementation((async (
      input: RequestInfo | URL,
    ) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/auth/login")) {
        return backendLoginResponse({
          id: "u-pat-1",
          email: "pat@example.com",
          full_name: "Pat Ient",
          role: "patient",
        });
      }
      return { ok: true } as Response;
    }) as unknown as typeof fetch);

    const out = await authClientV2.login("pat@example.com", "secret");

    expect(out.data?.user?.role).toBe("patient");
    expect(out.data?.user?.tenant_id).toBeUndefined();
    expect(out.data?.user?.email_verified).toBeUndefined();

    const stored = JSON.parse(localStorage.getItem("mediloop_v2_user")!);
    expect(stored.role).toBe("patient");
  });
});
