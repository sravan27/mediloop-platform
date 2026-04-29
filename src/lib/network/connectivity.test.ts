/* @vitest-environment jsdom */
/**
 * Covers: ConnectivityError, isConnectivityError, isNavigatorOffline,
 * assertNavigatorOnline, isLikelyConnectivityFailure, toConnectivityError.
 */
import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import {
  ConnectivityError,
  assertInternetReachable,
  assertNavigatorOnline,
  getInternetProbeUrl,
  getInternetProbeUrls,
  isConnectivityError,
  isLikelyConnectivityFailure,
  isNavigatorOffline,
  isUnreachableHttpStatus,
  toConnectivityError,
} from "./connectivity";

describe("ConnectivityError", () => {
  it("has code CONNECTIVITY and default message", () => {
    const e = new ConnectivityError();
    expect(e.code).toBe("CONNECTIVITY");
    expect(e.name).toBe("ConnectivityError");
    expect(e.message).toContain("internet");
  });

  it("accepts custom message and cause", () => {
    const inner = new Error("inner");
    const e = new ConnectivityError("custom", { cause: inner });
    expect(e.message).toBe("custom");
    expect(e.cause).toBe(inner);
  });
});

describe("isConnectivityError", () => {
  it("returns true only for ConnectivityError instances", () => {
    expect(isConnectivityError(new ConnectivityError())).toBe(true);
    expect(isConnectivityError(new Error("x"))).toBe(false);
    expect(isConnectivityError(null)).toBe(false);
  });
});

describe("isNavigatorOffline", () => {
  beforeEach(() => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      writable: true,
      value: true,
    });
  });

  it("returns false when navigator.onLine is true", () => {
    navigator.onLine = true;
    expect(isNavigatorOffline()).toBe(false);
  });

  it("returns true when navigator.onLine is false", () => {
    navigator.onLine = false;
    expect(isNavigatorOffline()).toBe(true);
  });
});

describe("assertNavigatorOnline", () => {
  afterEach(() => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      writable: true,
      value: true,
    });
  });

  it("does not throw when online", () => {
    navigator.onLine = true;
    expect(() => assertNavigatorOnline()).not.toThrow();
  });

  it("throws ConnectivityError when offline", () => {
    navigator.onLine = false;
    expect(() => assertNavigatorOnline()).toThrow(ConnectivityError);
    try {
      assertNavigatorOnline();
    } catch (e) {
      expect(isConnectivityError(e)).toBe(true);
      expect((e as ConnectivityError).message).toContain("offline");
    }
  });
});

describe("isLikelyConnectivityFailure", () => {
  it("returns true for ConnectivityError", () => {
    expect(isLikelyConnectivityFailure(new ConnectivityError())).toBe(true);
  });

  it("returns true for TypeError Failed to fetch", () => {
    expect(
      isLikelyConnectivityFailure(new TypeError("Failed to fetch")),
    ).toBe(true);
  });

  it("returns true for Load failed (Safari-style)", () => {
    expect(isLikelyConnectivityFailure(new TypeError("Load failed"))).toBe(
      true,
    );
  });

  it("returns true for DOMException NetworkError", () => {
    const e = new DOMException("x", "NetworkError");
    expect(isLikelyConnectivityFailure(e)).toBe(true);
  });

  it("returns false for unrelated TypeError", () => {
    expect(isLikelyConnectivityFailure(new TypeError("Cannot read x"))).toBe(
      false,
    );
  });

  it("returns false for normal Error", () => {
    expect(isLikelyConnectivityFailure(new Error("Invalid credentials"))).toBe(
      false,
    );
  });

  it("returns true for Safari-style connection lost", () => {
    expect(
      isLikelyConnectivityFailure(
        new TypeError("The network connection was lost."),
      ),
    ).toBe(true);
  });

  it("returns true when AggregateError contains a fetch-like TypeError", () => {
    const ae = new AggregateError([
      new TypeError("Failed to fetch"),
      new Error("other"),
    ]);
    expect(isLikelyConnectivityFailure(ae)).toBe(true);
  });
});

describe("isUnreachableHttpStatus", () => {
  it("returns true for gateway and timeout statuses", () => {
    expect(isUnreachableHttpStatus(503)).toBe(true);
    expect(isUnreachableHttpStatus(504)).toBe(true);
    expect(isUnreachableHttpStatus(522)).toBe(true);
  });

  it("returns false for typical auth responses", () => {
    expect(isUnreachableHttpStatus(401)).toBe(false);
    expect(isUnreachableHttpStatus(400)).toBe(false);
  });
});

describe("toConnectivityError", () => {
  it("returns same instance if already ConnectivityError", () => {
    const e = new ConnectivityError("x");
    expect(toConnectivityError(e)).toBe(e);
  });

  it("wraps fetch-like failures", () => {
    const wrapped = toConnectivityError(new TypeError("Failed to fetch"));
    expect(isConnectivityError(wrapped)).toBe(true);
    expect(wrapped.cause).toBeInstanceOf(TypeError);
  });
});

describe("assertInternetReachable / probe URL helpers", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.unstubAllEnvs();
  });

  it("skips fetch when VITE_INTERNET_PROBE is false", async () => {
    vi.stubEnv("VITE_INTERNET_PROBE", "false");
    globalThis.fetch = vi.fn();
    await assertInternetReachable();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("throws ConnectivityError when all probes fail", async () => {
    globalThis.fetch = vi
      .fn()
      .mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(assertInternetReachable()).rejects.toThrow(
      /Can't reach the internet/i,
    );
    expect(globalThis.fetch).toHaveBeenCalledTimes(
      getInternetProbeUrls().length,
    );
  });

  it("resolves when the first probe succeeds", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true } as Response);
    await expect(assertInternetReachable()).resolves.toBeUndefined();
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(String(globalThis.fetch.mock.calls[0]?.[0])).toContain("gstatic");
  });

  it("tries fallback URL when earlier probe fails like offline", async () => {
    globalThis.fetch = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ ok: true } as Response);

    await assertInternetReachable();

    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    expect(String(globalThis.fetch.mock.calls[0]?.[0])).toContain("gstatic");
    expect(String(globalThis.fetch.mock.calls[1]?.[0])).toContain("example");
  });

  it("getInternetProbeUrls defaults to builtin list when env unset", () => {
    expect(getInternetProbeUrls()).toHaveLength(2);
    expect(getInternetProbeUrls()[0]).toContain("gstatic");
    expect(getInternetProbeUrl()).toBe(getInternetProbeUrls()[0]);
  });

  it("parses comma-separated VITE_CONNECTIVITY_PROBE_URL", () => {
    vi.stubEnv(
      "VITE_CONNECTIVITY_PROBE_URL",
      " https://first.test/a , https://second.test/b ",
    );
    expect(getInternetProbeUrls()).toEqual([
      "https://first.test/a",
      "https://second.test/b",
    ]);
  });

  it("getInternetProbeUrl respects single VITE_CONNECTIVITY_PROBE_URL", () => {
    vi.stubEnv("VITE_CONNECTIVITY_PROBE_URL", "https://probe.example/health");
    expect(getInternetProbeUrl()).toBe("https://probe.example/health");
  });
});
