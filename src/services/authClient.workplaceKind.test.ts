/* @vitest-environment jsdom */
/**
 * Slice 9a — `authClient.register` must put `workplaceKind`,
 * `workplaceName`, and `pharmacyName` into the JSON body when callers
 * pass them. The backend uses `workplaceKind` to pick the new tenant's
 * `tenant_type` (doctor_cabinet | clinic | pharmacy), so dropping it
 * here would silently break the doctor cabinet vs clinic distinction.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authClient } from "./authClient";

function jsonBodyOf(
  init: RequestInit | undefined,
): Record<string, unknown> | null {
  if (!init || typeof init.body !== "string") return null;
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function registerResponse(): Response {
  return {
    ok: true,
    json: async () => ({
      user: { id: "u1", email: "doc@test.com" },
      requiresVerification: true,
    }),
  } as unknown as Response;
}

describe("authClient.register — workplaceKind payload", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => true,
    });
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("doctor + cabinet → request body carries workplaceKind=cabinet", async () => {
    const captured: { url?: string; init?: RequestInit } = {};
    globalThis.fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        captured.url = String(input);
        captured.init = init;
        return registerResponse();
      },
    ) as unknown as typeof fetch;

    await authClient.register("doc@test.com", "Pass1234!", "Dr Doe", "doctor", {
      workplaceKind: "cabinet",
      workplaceName: "Dr Doe Cabinet",
    });

    expect(captured.url).toMatch(/\/api\/auth\/register$/);
    const body = jsonBodyOf(captured.init);
    expect(body).not.toBeNull();
    expect(body?.role).toBe("doctor");
    expect(body?.workplaceKind).toBe("cabinet");
    expect(body?.workplaceName).toBe("Dr Doe Cabinet");
    expect(body?.pharmacyName).toBeUndefined();
  });

  it("doctor + clinic → request body carries workplaceKind=clinic", async () => {
    const captured: { init?: RequestInit } = {};
    globalThis.fetch = vi.fn(async (_url, init) => {
      captured.init = init;
      return registerResponse();
    }) as unknown as typeof fetch;

    await authClient.register("c@test.com", "Pass1234!", "Carla", "doctor", {
      workplaceKind: "clinic",
      workplaceName: "Centre Médical",
    });

    const body = jsonBodyOf(captured.init);
    expect(body?.workplaceKind).toBe("clinic");
    expect(body?.workplaceName).toBe("Centre Médical");
  });

  it("pharmacist → request body carries workplaceKind=pharmacy", async () => {
    const captured: { init?: RequestInit } = {};
    globalThis.fetch = vi.fn(async (_url, init) => {
      captured.init = init;
      return registerResponse();
    }) as unknown as typeof fetch;

    await authClient.register("p@test.com", "Pass1234!", "Felix", "pharmacist", {
      workplaceKind: "pharmacy",
      pharmacyName: "Pharmacie du Centre",
    });

    const body = jsonBodyOf(captured.init);
    expect(body?.workplaceKind).toBe("pharmacy");
    expect(body?.pharmacyName).toBe("Pharmacie du Centre");
  });

  it("patient signup omits workplaceKind from request body", async () => {
    const captured: { init?: RequestInit } = {};
    globalThis.fetch = vi.fn(async (_url, init) => {
      captured.init = init;
      return registerResponse();
    }) as unknown as typeof fetch;

    await authClient.register("p@test.com", "Pass1234!", "Patty", "patient");

    const body = jsonBodyOf(captured.init);
    expect(body?.role).toBe("patient");
    expect(body?.workplaceKind).toBeUndefined();
    expect(body?.workplaceName).toBeUndefined();
    expect(body?.pharmacyName).toBeUndefined();
  });
});
