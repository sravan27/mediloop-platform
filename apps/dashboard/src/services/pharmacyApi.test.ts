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
  acceptPharmacyInbox,
  assemblePharmacyOrder,
  getPharmacyAssembledOrder,
  getPharmacyInboxRow,
  getPreparationSnapshot,
  listPharmacyInbox,
  lockOrderForPayment,
  rejectPharmacyInbox,
  startPharmacyPreparation,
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

  // ---------------------------------------------------------------------
  // Frontend PR 6 — write actions
  // ---------------------------------------------------------------------

  it("acceptPharmacyInbox POSTs to the accept route and unwraps inbox", async () => {
    const f = mockFetchOnce({ inbox: { id: "inb-1", status: "accepted" } });
    const out = await acceptPharmacyInbox("inb-1");
    const url = f.mock.calls[0]?.[0] as string;
    const init = f.mock.calls[0]?.[1] as RequestInit;
    expect(url).toBe(
      "http://api.test/api/pharmacy/prescriptions/inb-1/accept",
    );
    expect(init.method).toBe("POST");
    expect(out.status).toBe("accepted");
  });

  it("acceptPharmacyInbox surfaces invalid_inbox_status as PrescriptionsApiError", async () => {
    mockFetchOnce(
      {
        error: "Inbox row is in status \"accepted\".",
        code: "invalid_inbox_status",
      },
      { status: 409 },
    );
    await expect(acceptPharmacyInbox("inb-1")).rejects.toMatchObject({
      name: "PrescriptionsApiError",
      status: 409,
      code: "invalid_inbox_status",
    });
  });

  it("rejectPharmacyInbox sends the reason in the body", async () => {
    const f = mockFetchOnce({ inbox: { id: "inb-1", status: "rejected" } });
    await rejectPharmacyInbox("inb-1", "out of stock");
    const init = f.mock.calls[0]?.[1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ reason: "out of stock" });
  });

  it("startPharmacyPreparation hits start-preparation", async () => {
    const f = mockFetchOnce({
      inbox: { id: "inb-1", status: "preparing" },
      prescription: { id: "rx-1", patientId: "pat-1" },
      preparationStartedAt: "2026-05-13T10:00:00Z",
      items: [],
      overallStatus: "ready_to_assemble",
    });
    await startPharmacyPreparation("inb-1");
    expect(f.mock.calls[0]?.[0]).toBe(
      "http://api.test/api/pharmacy/prescriptions/inb-1/start-preparation",
    );
    expect((f.mock.calls[0]?.[1] as RequestInit).method).toBe("POST");
  });

  it("assemblePharmacyOrder posts the full items array", async () => {
    const f = mockFetchOnce({
      order: { id: "ord-1", status: "draft" },
      items: [],
      kindCounts: { exact: 1, generic: 0, unavailable: 0, deferred: 0 },
      patientChoiceCounts: {
        accepted_generic: 0,
        refused_generic: 0,
        wants_later_delivery: 0,
        transfer_remaining_to_other_pharmacy: 0,
      },
    });
    const body = {
      items: [
        {
          prescriptionItemId: "it-1",
          fulfilmentKind: "exact" as const,
          quantity: 2,
        },
      ],
    };
    await assemblePharmacyOrder("inb-1", body);
    const init = f.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(init.body as string)).toEqual(body);
    expect((f.mock.calls[0]?.[0] as string)).toBe(
      "http://api.test/api/pharmacy/prescriptions/inb-1/assemble-order",
    );
  });

  it("assemblePharmacyOrder surfaces missing_prescription_items 400", async () => {
    mockFetchOnce(
      {
        error: "Request must cover every prescription item.",
        code: "missing_prescription_items",
      },
      { status: 400 },
    );
    await expect(
      assemblePharmacyOrder("inb-1", { items: [] }),
    ).rejects.toMatchObject({
      code: "missing_prescription_items",
      status: 400,
    });
  });

  it("getPharmacyAssembledOrder returns null on order_not_found 404", async () => {
    mockFetchOnce(
      { error: "No assembled order exists yet.", code: "order_not_found" },
      { status: 404 },
    );
    const out = await getPharmacyAssembledOrder("inb-1");
    expect(out).toBeNull();
  });

  it("getPharmacyAssembledOrder re-throws non-order_not_found errors", async () => {
    mockFetchOnce(
      { error: "boom", code: "invalid_inbox_id" },
      { status: 400 },
    );
    await expect(getPharmacyAssembledOrder("inb-1")).rejects.toMatchObject({
      code: "invalid_inbox_id",
    });
  });

  it("lockOrderForPayment hits lock-for-payment + returns slim summary", async () => {
    const f = mockFetchOnce({
      orderId: "ord-1",
      paymentRecordId: "pay-1",
      provider: "stripe",
      status: "open",
      amount: 1234,
      currencyCode: "EUR",
      checkoutUrl: "https://checkout.example/abc",
      expiresAt: "2026-05-14T10:00:00Z",
      createdAt: "2026-05-13T10:00:00Z",
    });
    const out = await lockOrderForPayment("inb-1");
    expect(f.mock.calls[0]?.[0]).toBe(
      "http://api.test/api/pharmacy/prescriptions/inb-1/lock-for-payment",
    );
    expect(out.status).toBe("open");
    expect(out.provider).toBe("stripe");
    // The wire DOES carry checkoutUrl — the UI is responsible for
    // not rendering it. Surface contract test only.
    expect(out.checkoutUrl).toBeTruthy();
  });

  it("lockOrderForPayment surfaces concurrent_payment_request 409", async () => {
    mockFetchOnce(
      {
        error: "Another payment session is already open.",
        code: "concurrent_payment_request",
      },
      { status: 409 },
    );
    await expect(lockOrderForPayment("inb-1")).rejects.toMatchObject({
      code: "concurrent_payment_request",
      status: 409,
    });
  });
});
