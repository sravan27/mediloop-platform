/* @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/activeContext", () => ({
  buildAuthHeaders: (h: Record<string, string> | undefined) => ({
    Authorization: "Bearer test-jwt",
    ...(h ?? {}),
  }),
  getAccessToken: () => "test-jwt",
  MEDILOOP_API_BASE: "http://api.test",
}));

import { listPharmacyStock } from "./pharmacyInventoryApi";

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

describe("pharmacyInventoryApi", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("calls /api/pharmacy/stock with search and filter params", async () => {
    const f = mockFetchOnce({ items: [] });
    await listPharmacyStock({
      search: "amox",
      status: "low_stock",
      lowStock: true,
      underOrder: true,
      limit: 80,
    });
    const url = new URL(f.mock.calls[0]?.[0] as string);
    expect(url.pathname).toBe("/api/pharmacy/stock");
    expect(url.searchParams.get("search")).toBe("amox");
    expect(url.searchParams.get("status")).toBe("low_stock");
    expect(url.searchParams.get("lowStock")).toBe("true");
    expect(url.searchParams.get("underOrder")).toBe("true");
    expect(url.searchParams.get("limit")).toBe("80");
  });

  it("does not call catalog or marketplace endpoints", async () => {
    const f = mockFetchOnce({ items: [] });
    await listPharmacyStock();
    const url = String(f.mock.calls[0]?.[0]);
    expect(url).toContain("/api/pharmacy/stock");
    expect(url).not.toContain("/api/catalog");
    expect(url).not.toContain("marketplace");
  });

  it("unwraps items from the response envelope", async () => {
    mockFetchOnce({
      items: [
        {
          id: "s1",
          medicationCode: "123",
          medicationCodeSystem: "CIP13",
          medicationName: "Test",
          batchNumber: null,
          quantityAvailable: 5,
          quantityReserved: 0,
          reorderThreshold: 10,
          availabilityStatus: "in_stock",
          isLowStock: true,
          hasPendingSupplierOrder: false,
          expectedRestockDate: null,
          lastMovementAt: null,
        },
      ],
    });
    const res = await listPharmacyStock();
    expect(res.items).toHaveLength(1);
    expect(res.items[0].isLowStock).toBe(true);
  });
});
