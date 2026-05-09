/* @vitest-environment jsdom */
/**
 * Regression: at startup we have several call paths that all want to verify
 * the V2 JWT against the backend (AuthProvider cold start under React Strict
 * Mode + useStorageEvents + useVisibilityChange + useSessionPolling +
 * useProfileFetch instances). Without dedupe, each one fires its own
 * `GET /api/auth/profile`, the backend's `fetchAppSessionProfile` does ~5
 * Postgres queries per call, and on Neon free-tier the resulting 2–3
 * concurrent slow round-trips block the dashboard-access query and the
 * spinner appears to hang forever.
 *
 * Module-level `fetchProfileForV2JwtInFlight` collapses concurrent callers
 * to a single network request keyed by `(userId, accessToken)`. These tests
 * pin that behavior down.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchProfileForV2Jwt } from "./useProfileFetch";

vi.mock("@/lib/activeContext", () => ({
  buildAuthHeaders: (h?: Record<string, string>) => ({ ...(h || {}) }),
}));

function makeProfileResponse(): Response {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      profile: {
        id: "u-1",
        role: "pharmacist",
        full_name: "Pharma Cist",
        email: "p@example.com",
      },
      permissions: ["x", "y"],
    }),
  } as unknown as Response;
}

describe("fetchProfileForV2Jwt — module-level in-flight dedupe", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("collapses concurrent callers with the same (userId, accessToken) into a single fetch", async () => {
    let resolveFetch: (r: Response) => void = () => {};
    const pendingFetch = new Promise<Response>((r) => {
      resolveFetch = r;
    });
    vi.mocked(globalThis.fetch).mockReturnValue(pendingFetch);

    // Five callers fire in the same tick — the kind of pile-up we get from
    // StrictMode + multiple session listeners post-login.
    const callers = [
      fetchProfileForV2Jwt("u-1", "tok-1"),
      fetchProfileForV2Jwt("u-1", "tok-1"),
      fetchProfileForV2Jwt("u-1", "tok-1"),
      fetchProfileForV2Jwt("u-1", "tok-1"),
      fetchProfileForV2Jwt("u-1", "tok-1"),
    ];

    expect(globalThis.fetch).toHaveBeenCalledTimes(1);

    resolveFetch(makeProfileResponse());
    const results = await Promise.all(callers);

    // All five callers receive the same shape. We don't assert reference
    // equality on the result objects (the JSON body is parsed once but the
    // promise is awaited five times) — only that the in-flight count == 1.
    for (const r of results) {
      expect(r.status).toBe("ok");
    }
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it("re-fetches after the in-flight promise has settled (no stale caching)", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(makeProfileResponse());

    await fetchProfileForV2Jwt("u-1", "tok-1");
    await fetchProfileForV2Jwt("u-1", "tok-1");

    // The dedupe map is cleared as soon as the first promise settles, so the
    // second call (which happens AFTER the first awaited) should fire its own
    // network request. Otherwise we'd have a stale-data trap.
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it("does NOT collapse different users into the same in-flight slot", async () => {
    let resolveFetch: (r: Response) => void = () => {};
    const pendingFetch = new Promise<Response>((r) => {
      resolveFetch = r;
    });
    vi.mocked(globalThis.fetch).mockReturnValue(pendingFetch);

    const a = fetchProfileForV2Jwt("u-1", "tok-1");
    const b = fetchProfileForV2Jwt("u-2", "tok-2");

    // Different keys — must be two separate fetches.
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);

    resolveFetch(makeProfileResponse());
    await Promise.all([a, b]);
  });

  it("clears the in-flight slot even when the fetch rejects", async () => {
    vi.mocked(globalThis.fetch).mockRejectedValueOnce(new Error("boom"));

    const first = await fetchProfileForV2Jwt("u-3", "tok-3");
    expect(first.status).toBe("failed");

    // Slot must be released so a subsequent retry actually fires a new
    // network request rather than re-resolving the previous failure.
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(makeProfileResponse());
    const second = await fetchProfileForV2Jwt("u-3", "tok-3");
    expect(second.status).toBe("ok");
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it("normalizes 401 and 403 to 'unauthorized' and clears the slot", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({}),
    } as unknown as Response);

    const first = await fetchProfileForV2Jwt("u-4", "tok-4");
    expect(first.status).toBe("unauthorized");

    vi.mocked(globalThis.fetch).mockResolvedValueOnce(makeProfileResponse());
    const second = await fetchProfileForV2Jwt("u-4", "tok-4");
    expect(second.status).toBe("ok");
  });
});
