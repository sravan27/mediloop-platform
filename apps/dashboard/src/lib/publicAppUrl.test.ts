/* @vitest-environment jsdom */
import { describe, expect, it, afterEach, vi } from "vitest";

describe("getPublicAppOrigin", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("uses VITE_PUBLIC_APP_URL origin when set", async () => {
    vi.stubEnv("VITE_PUBLIC_APP_URL", "https://app.example.com/app/");
    vi.stubGlobal("window", { location: { origin: "http://localhost:3000" } });
    const { getPublicAppOrigin } = await import("./publicAppUrl");
    expect(getPublicAppOrigin()).toBe("https://app.example.com");
  });

  it("falls back to window.location.origin when VITE_PUBLIC_APP_URL unset", async () => {
    vi.stubGlobal("window", { location: { origin: "http://localhost:3000" } });
    const { getPublicAppOrigin } = await import("./publicAppUrl");
    expect(getPublicAppOrigin()).toBe("http://localhost:3000");
  });

  it("uses localhost:3000 when window is unavailable", async () => {
    vi.stubGlobal("window", undefined);
    const { getPublicAppOrigin } = await import("./publicAppUrl");
    expect(getPublicAppOrigin()).toBe("http://localhost:3000");
  });
});
