/* @vitest-environment node */
/**
 * Frontend PR 1 — wire-shape contract tests for `prescriptionsApi`.
 *
 * We don't hit the network. We assert:
 *   1. URLs are well-formed against `MEDILOOP_API_BASE`.
 *   2. Query-string encoding for list params is correct.
 *   3. The client unwraps the backend's nested envelopes
 *      (`{ prescription }`, `{ items, nextCursor }`, etc.).
 *   4. Non-2xx responses surface as `PrescriptionsApiError` carrying
 *      both `status` and the backend's `code`.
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
  getActivePlanForItem,
  getPrescription,
  getRecurringPlan,
  getRefillRequest,
  listPrescriptionItems,
  listPrescriptions,
  PrescriptionsApiError,
} from "./prescriptionsApi";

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

describe("prescriptionsApi", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  // -------------------------------------------------------------------------
  // listPrescriptions
  // -------------------------------------------------------------------------

  it("listPrescriptions builds the correct URL with all params", async () => {
    const f = mockFetchOnce({ items: [], nextCursor: null });
    await listPrescriptions({
      limit: 10,
      cursor: "cur-1",
      status: "signed",
      createdAfter: "2026-01-01T00:00:00Z",
      createdBefore: "2026-12-31T00:00:00Z",
    });
    const url = f.mock.calls[0]?.[0] as string;
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe("http://api.test/api/prescriptions");
    expect(u.searchParams.get("limit")).toBe("10");
    expect(u.searchParams.get("cursor")).toBe("cur-1");
    expect(u.searchParams.get("status")).toBe("signed");
    expect(u.searchParams.get("createdAfter")).toBe("2026-01-01T00:00:00Z");
    expect(u.searchParams.get("createdBefore")).toBe("2026-12-31T00:00:00Z");
  });

  it("listPrescriptions omits optional params when not supplied", async () => {
    const f = mockFetchOnce({ items: [], nextCursor: null });
    await listPrescriptions();
    const url = new URL(f.mock.calls[0]?.[0] as string);
    expect(url.searchParams.has("limit")).toBe(false);
    expect(url.searchParams.has("cursor")).toBe(false);
    expect(url.searchParams.has("status")).toBe(false);
  });

  it("listPrescriptions returns { items, nextCursor } verbatim", async () => {
    mockFetchOnce({
      items: [{ id: "rx-1", status: "signed" }],
      nextCursor: "cur-next",
    });
    const out = await listPrescriptions();
    expect(out.items.length).toBe(1);
    expect(out.nextCursor).toBe("cur-next");
  });

  // -------------------------------------------------------------------------
  // getPrescription
  // -------------------------------------------------------------------------

  it("getPrescription unwraps the { prescription } envelope", async () => {
    mockFetchOnce({ prescription: { id: "rx-1", status: "signed" } });
    const rx = await getPrescription("rx-1");
    expect(rx.id).toBe("rx-1");
    expect(rx.status).toBe("signed");
  });

  it("getPrescription URL-encodes the id", async () => {
    const f = mockFetchOnce({ prescription: { id: "weird/id", status: "signed" } });
    await getPrescription("weird/id");
    const url = f.mock.calls[0]?.[0] as string;
    expect(url).toBe("http://api.test/api/prescriptions/weird%2Fid");
  });

  // -------------------------------------------------------------------------
  // listPrescriptionItems
  // -------------------------------------------------------------------------

  it("listPrescriptionItems unwraps { items }", async () => {
    mockFetchOnce({
      items: [
        { id: "it-1", prescriptionId: "rx-1", medicationName: "Amox" },
      ],
    });
    const out = await listPrescriptionItems("rx-1");
    expect(out.length).toBe(1);
    expect(out[0]?.medicationName).toBe("Amox");
  });

  // -------------------------------------------------------------------------
  // getActivePlanForItem
  // -------------------------------------------------------------------------

  it("getActivePlanForItem returns null when backend says null", async () => {
    mockFetchOnce({ plan: null });
    const plan = await getActivePlanForItem("rx-1", "it-1");
    expect(plan).toBeNull();
  });

  it("getActivePlanForItem returns the plan when present", async () => {
    mockFetchOnce({
      plan: { id: "plan-1", status: "active", refillsUsed: 2 },
    });
    const plan = await getActivePlanForItem("rx-1", "it-1");
    expect(plan?.id).toBe("plan-1");
    expect(plan?.status).toBe("active");
  });

  it("getActivePlanForItem hits the nested URL with encoded segments", async () => {
    const f = mockFetchOnce({ plan: null });
    await getActivePlanForItem("rx 1", "it/1");
    const url = f.mock.calls[0]?.[0] as string;
    expect(url).toBe(
      "http://api.test/api/prescriptions/rx%201/items/it%2F1/recurring-plan",
    );
  });

  // -------------------------------------------------------------------------
  // getRecurringPlan + getRefillRequest unwrap their envelopes too
  // -------------------------------------------------------------------------

  it("getRecurringPlan unwraps { plan }", async () => {
    mockFetchOnce({ plan: { id: "plan-1", status: "paused" } });
    const plan = await getRecurringPlan("plan-1");
    expect(plan.status).toBe("paused");
  });

  it("getRefillRequest unwraps { request }", async () => {
    mockFetchOnce({ request: { id: "rr-1", status: "approved" } });
    const r = await getRefillRequest("rr-1");
    expect(r.status).toBe("approved");
  });

  // -------------------------------------------------------------------------
  // Error surface
  // -------------------------------------------------------------------------

  it("throws PrescriptionsApiError carrying status + backend code on 404", async () => {
    mockFetchOnce(
      { error: "Prescription not found.", code: "prescription_not_found" },
      { status: 404 },
    );
    await expect(getPrescription("missing")).rejects.toMatchObject({
      name: "PrescriptionsApiError",
      status: 404,
      code: "prescription_not_found",
    });
  });

  it("falls back to generic code when the backend omits one", async () => {
    mockFetchOnce({ error: "boom" }, { status: 500 });
    await expect(getPrescription("x")).rejects.toBeInstanceOf(
      PrescriptionsApiError,
    );
  });
});
