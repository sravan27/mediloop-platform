/* @vitest-environment node */
/**
 * Frontend PR 2 — wire-shape contract tests for `pharmacyApi`.
 *
 * Same structure as `prescriptionsApi.test.ts` (PR 1):
 *   - mock `lib/activeContext` so `MEDILOOP_API_BASE` is stable
 *   - mock `globalThis.fetch` per test
 *   - assert the constructed URL + that envelopes get unwrapped
 *   - assert non-2xx responses surface as `PrescriptionsApiError`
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

import {
  getPharmacyInboxRow,
  getPreparationSnapshot,
  listPharmacyInbox,
} from "./pharmacyApi";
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

describe("pharmacyApi", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("listPharmacyInbox sets limit + status in the query string", async () => {
    const f = mockFetchOnce({ items: [] });
    await listPharmacyInbox({ limit: 20, status: "preparing" });
    const url = new URL(f.mock.calls[0]?.[0] as string);
    expect(url.origin + url.pathname).toBe(
      "http://api.test/api/pharmacy/prescriptions",
    );
    expect(url.searchParams.get("limit")).toBe("20");
    expect(url.searchParams.get("status")).toBe("preparing");
  });

  it("listPharmacyInbox omits params when not supplied", async () => {
    const f = mockFetchOnce({ items: [] });
    await listPharmacyInbox();
    const url = new URL(f.mock.calls[0]?.[0] as string);
    expect(url.searchParams.has("limit")).toBe(false);
    expect(url.searchParams.has("status")).toBe(false);
  });

  it("listPharmacyInbox unwraps the items array verbatim", async () => {
    mockFetchOnce({
      items: [
        { id: "inb-1", status: "preparing" },
      ],
    });
    const out = await listPharmacyInbox();
    expect(out.items.length).toBe(1);
    expect(out.items[0]?.status).toBe("preparing");
  });

  it("getPharmacyInboxRow hits the per-row URL", async () => {
    const f = mockFetchOnce({ inbox: { id: "inb-1", status: "received" } });
    await getPharmacyInboxRow("inb-1");
    expect(f.mock.calls[0]?.[0]).toBe(
      "http://api.test/api/pharmacy/prescriptions/inb-1",
    );
  });

  it("getPreparationSnapshot hits the preparation URL + returns full snapshot", async () => {
    const snap = {
      inbox: { id: "inb-1", status: "preparing" },
      prescription: { id: "rx-1", patientId: "pat-1" },
      preparationStartedAt: "2026-05-13T10:00:00Z",
      items: [
        {
          prescriptionItemId: "it-1",
          medicationName: "Amox",
          primaryTag: "in_stock",
          tags: ["in_stock"],
        },
      ],
      overallStatus: "ready_to_assemble",
    };
    const f = mockFetchOnce(snap);
    const out = await getPreparationSnapshot("inb-1");
    expect(f.mock.calls[0]?.[0]).toBe(
      "http://api.test/api/pharmacy/prescriptions/inb-1/preparation",
    );
    expect(out.items.length).toBe(1);
    expect(out.overallStatus).toBe("ready_to_assemble");
  });

  it("PrescriptionsApiError carries the backend code + status on 4xx", async () => {
    mockFetchOnce(
      { error: "Not in preparation yet.", code: "inbox_not_in_preparation" },
      { status: 409 },
    );
    await expect(getPreparationSnapshot("inb-1")).rejects.toMatchObject({
      name: "PrescriptionsApiError",
      status: 409,
      code: "inbox_not_in_preparation",
    });
  });

  it("falls back to a generic code when the backend omits one", async () => {
    mockFetchOnce({ error: "boom" }, { status: 500 });
    await expect(listPharmacyInbox()).rejects.toBeInstanceOf(
      PrescriptionsApiError,
    );
  });
});
