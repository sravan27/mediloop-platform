/* @vitest-environment node */
/**
 * Frontend PR 2 — wire-shape contract tests for `ordersApi`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/activeContext", () => ({
  buildAuthHeaders: (h: Record<string, string> | undefined) => ({
    Authorization: "Bearer test-jwt",
    ...(h ?? {}),
  }),
  getAccessToken: () => "test-jwt",
  MEDILOOP_API_BASE: "http://api.test",
}));

import { getOrderStatus, getPharmacyPackage } from "./ordersApi";
import { PrescriptionsApiError } from "./prescriptionsApi";

const originalFetch = globalThis.fetch;

function mockFetchOnce(body: unknown, init: ResponseInit = { status: 200 }) {
  const fn = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      ...init,
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
    }),
  );
  globalThis.fetch = fn;
  return fn;
}

describe("ordersApi", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("getOrderStatus hits /api/orders/:id/status and unwraps { order }", async () => {
    const f = mockFetchOnce({
      order: { id: "ord-1", status: "paid" },
    });
    const out = await getOrderStatus("ord-1");
    expect(f.mock.calls[0]?.[0]).toBe(
      "http://api.test/api/orders/ord-1/status",
    );
    expect(out.id).toBe("ord-1");
    expect(out.status).toBe("paid");
  });

  it("getOrderStatus surfaces 404 with backend code", async () => {
    mockFetchOnce(
      { error: "Order not found.", code: "order_not_found" },
      { status: 404 },
    );
    await expect(getOrderStatus("missing")).rejects.toMatchObject({
      name: "PrescriptionsApiError",
      status: 404,
      code: "order_not_found",
    });
  });

  it("getPharmacyPackage returns the { package, delivery } envelope as-is", async () => {
    const body = {
      package: { id: "pkg-1", status: "sealed" },
      delivery: { id: "del-1", status: "in_transit" },
    };
    const f = mockFetchOnce(body);
    const out = await getPharmacyPackage("pkg-1");
    expect(f.mock.calls[0]?.[0]).toBe(
      "http://api.test/api/pharmacy/packages/pkg-1",
    );
    expect(out.package.id).toBe("pkg-1");
    expect(out.delivery?.status).toBe("in_transit");
  });

  it("getPharmacyPackage tolerates delivery=null (not yet sealed)", async () => {
    mockFetchOnce({
      package: { id: "pkg-1", status: "created" },
      delivery: null,
    });
    const out = await getPharmacyPackage("pkg-1");
    expect(out.delivery).toBeNull();
  });

  it("PrescriptionsApiError is thrown on package 5xx", async () => {
    mockFetchOnce({ error: "boom" }, { status: 500 });
    await expect(getPharmacyPackage("pkg-1")).rejects.toBeInstanceOf(
      PrescriptionsApiError,
    );
  });
});
