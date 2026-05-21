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

import {
  adjustPharmacyStock,
  listPharmacyStock,
  listPharmacyStockMovements,
} from "./pharmacyInventoryApi";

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
    const f = mockFetchOnce({ items: [], total: 0 });
    await listPharmacyStock({
      search: "amox",
      status: "low_stock",
      lowStock: true,
      underOrder: true,
      sortBy: "name",
      sortDir: "asc",
      limit: 80,
    });
    const url = new URL(f.mock.calls[0]?.[0] as string);
    expect(url.pathname).toBe("/api/pharmacy/stock");
    expect(url.searchParams.get("search")).toBe("amox");
    expect(url.searchParams.get("status")).toBe("low_stock");
    expect(url.searchParams.get("lowStock")).toBe("true");
    expect(url.searchParams.get("underOrder")).toBe("true");
    expect(url.searchParams.get("sortBy")).toBe("name");
    expect(url.searchParams.get("sortDir")).toBe("asc");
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
          medicationCatalogId: null,
          catalogDisplayName: null,
          batchNumber: null,
          quantityAvailable: 5,
          quantityReserved: 0,
          reorderThreshold: 10,
          availabilityStatus: "in_stock",
          isLowStock: true,
          hasPendingSupplierOrder: false,
          expectedRestockDate: null,
          lastMovementAt: null,
          expiryDate: null,
          prescriptionRequired: false,
          securedPrescriptionRequired: false,
          controlledSubstanceFlag: false,
        },
      ],
      total: 1,
    });
    const res = await listPharmacyStock();
    expect(res.items).toHaveLength(1);
    expect(res.total).toBe(1);
    expect(res.items[0].isLowStock).toBe(true);
  });

  it("listPharmacyStockMovements hits tenant stock movements path", async () => {
    const f = mockFetchOnce({ stockItem: { id: "s1" }, movements: [] });
    await listPharmacyStockMovements("s1");
    const url = String(f.mock.calls[0]?.[0]);
    expect(url).toContain("/api/pharmacy/stock/s1/movements");
    expect(url).not.toContain("/api/catalog");
  });

  it("adjustPharmacyStock POSTs to adjust endpoint only", async () => {
    const f = mockFetchOnce({
      stockItem: { id: "s1", quantityAvailable: 10, quantityReserved: 0 },
      movement: { id: "m1" },
      quantitiesBefore: { quantityAvailable: 10, quantityReserved: 0 },
      quantitiesAfter: { quantityAvailable: 15, quantityReserved: 0 },
    });
    await adjustPharmacyStock("s1", {
      kind: "received",
      quantity: 5,
      note: "Inbound",
    });
    const url = String(f.mock.calls[0]?.[0]);
    expect(url).toContain("/api/pharmacy/stock/s1/adjust");
    expect(url).not.toContain("marketplace");
  });
});
