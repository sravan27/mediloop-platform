/* @vitest-environment jsdom */
/**
 * authClient login/register: assertNavigatorOnline + fetch connectivity mapping.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectivityError } from "@/lib/network/connectivity";
import { authClient } from "./authClient";

/** First fetch is internet probe (no-cors GET); second is auth API. */
function probeOkResponse(): Response {
  return { ok: true } as Response;
}

describe("authClient connectivity (login / register)", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.stubEnv(
      "VITE_CONNECTIVITY_PROBE_URL",
      "https://single-probe.test/ping",
    );
    vi.spyOn(console, "log").mockImplementation(() => {});
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      writable: true,
      value: true,
    });
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    vi.mocked(console.log).mockRestore();
    vi.unstubAllEnvs();
    globalThis.fetch = originalFetch;
    localStorage.clear();
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      writable: true,
      value: true,
    });
  });

  describe("login", () => {
    it("throws ConnectivityError when navigator is offline (before fetch)", async () => {
      Object.defineProperty(navigator, "onLine", {
        configurable: true,
        writable: true,
        value: false,
      });

      await expect(
        authClient.login("a@b.com", "secret"),
      ).rejects.toThrow(ConnectivityError);

      expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it("throws ConnectivityError when fetch fails with Failed to fetch", async () => {
      vi.mocked(globalThis.fetch).mockRejectedValue(
        new TypeError("Failed to fetch"),
      );

      await expect(
        authClient.login("a@b.com", "secret"),
      ).rejects.toThrow(ConnectivityError);
    });

    it("throws Error (not ConnectivityError) when API returns 401", async () => {
      vi.mocked(globalThis.fetch).mockResolvedValue({
        ok: false,
        status: 401,
        text: async () =>
          JSON.stringify({ error: "Invalid email or password" }),
      } as Response);

      await expect(authClient.login("a@b.com", "wrong")).rejects.toThrow(
        "Invalid email or password",
      );
    });

    it("throws ConnectivityError when API returns 503", async () => {
      vi.mocked(globalThis.fetch)
        .mockResolvedValueOnce(probeOkResponse())
        .mockResolvedValue({
          ok: false,
          status: 503,
          text: async () => "Service Unavailable",
        } as Response);

      await expect(
        authClient.login("a@b.com", "secret"),
      ).rejects.toThrow(ConnectivityError);
    });

    it("throws ConnectivityError when error body is not JSON", async () => {
      vi.mocked(globalThis.fetch)
        .mockResolvedValueOnce(probeOkResponse())
        .mockResolvedValue({
          ok: false,
          status: 500,
          text: async () => "<html>error</html>",
        } as Response);

      await expect(
        authClient.login("a@b.com", "secret"),
      ).rejects.toThrow(ConnectivityError);
    });

    it("stores tokens when login succeeds", async () => {
      vi.mocked(globalThis.fetch)
        .mockResolvedValueOnce(probeOkResponse())
        .mockResolvedValue({
          ok: true,
          json: async () => ({
            access_token: "tok",
            token_type: "Bearer",
            expires_in: 3600,
            session_id: "sid",
            user: {
              id: "550e8400-e29b-41d4-a716-446655440000",
              email: "a@b.com",
              role: "patient",
              full_name: "Test",
            },
          }),
        } as Response);

      const data = await authClient.login("a@b.com", "secret");
      expect(data.access_token).toBe("tok");
      expect(localStorage.getItem("auth_token")).toBe("tok");
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/api\/auth\/login$/),
        expect.objectContaining({ method: "POST" }),
      );
    });
  });

  describe("register", () => {
    it("throws ConnectivityError when offline", async () => {
      Object.defineProperty(navigator, "onLine", {
        configurable: true,
        writable: true,
        value: false,
      });

      await expect(
        authClient.register("a@b.com", "secret", "Name", "patient"),
      ).rejects.toThrow(ConnectivityError);

      expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it("throws ConnectivityError when fetch fails", async () => {
      vi.mocked(globalThis.fetch).mockRejectedValue(
        new TypeError("Load failed"),
      );

      await expect(
        authClient.register("a@b.com", "secret", "Name", "patient"),
      ).rejects.toThrow(ConnectivityError);
    });

    it("throws Error when API returns 400", async () => {
      vi.mocked(globalThis.fetch)
        .mockResolvedValueOnce(probeOkResponse())
        .mockResolvedValue({
          ok: false,
          status: 400,
          text: async () =>
            JSON.stringify({ error: "Invalid email format" }),
        } as Response);

      await expect(
        authClient.register("bad", "secret", "Name", "patient"),
      ).rejects.toThrow("Invalid email format");
    });
  });
});
