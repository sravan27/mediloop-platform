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
  addPrescriptionItem,
  cancelPrescriptionDraft,
  createPrescriptionDraft,
  getActivePlanForItem,
  getPrescription,
  getRecurringPlan,
  getRefillRequest,
  listPrescriptionItems,
  listPrescriptions,
  PrescriptionsApiError,
  updatePrescriptionDraft,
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

  it("listPrescriptionItems returns [] when items field is missing", async () => {
    mockFetchOnce({});
    const out = await listPrescriptionItems("rx-1");
    expect(out).toEqual([]);
  });

  // -------------------------------------------------------------------------
  // getActivePlanForItem
  // -------------------------------------------------------------------------

  it("getActivePlanForItem returns null plan when backend says null", async () => {
    mockFetchOnce({
      plan: null,
      schedulingHint: { confidence: "low", manualReviewRequired: true },
    });
    const out = await getActivePlanForItem("rx-1", "it-1");
    expect(out.plan).toBeNull();
  });

  it("getActivePlanForItem returns the plan when present", async () => {
    mockFetchOnce({
      plan: { id: "plan-1", status: "active", refillsUsed: 2 },
      schedulingHint: {
        confidence: "high",
        manualReviewRequired: false,
        nextRefillDueDate: "2026-06-01",
      },
    });
    const out = await getActivePlanForItem("rx-1", "it-1");
    expect(out.plan?.id).toBe("plan-1");
    expect(out.plan?.status).toBe("active");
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

  // -------------------------------------------------------------------------
  // Frontend PR 4 — write actions
  // -------------------------------------------------------------------------

  it("createPrescriptionDraft POSTs the body and unwraps { prescription }", async () => {
    const f = mockFetchOnce(
      { prescription: { id: "rx-1", status: "draft" } },
      { status: 201 },
    );
    const out = await createPrescriptionDraft({
      countryCode: "FR",
      patientId: "pat-1",
      animalId: null,
      prescriptionType: "normal",
      recurrenceType: "one_off",
      clinicalContext: null,
    });
    expect(out.id).toBe("rx-1");
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/prescriptions");
    expect((init as RequestInit).method).toBe("POST");
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body).toMatchObject({
      countryCode: "FR",
      patientId: "pat-1",
      prescriptionType: "normal",
      recurrenceType: "one_off",
    });
  });

  it("createPrescriptionDraft maps vet_requires_animal to PrescriptionsApiError", async () => {
    mockFetchOnce(
      {
        error: "Veterinary prescriptions require an animal.",
        code: "vet_requires_animal",
      },
      { status: 400 },
    );
    await expect(
      createPrescriptionDraft({
        countryCode: "FR",
        patientId: "pat-1",
        animalId: null,
        prescriptionType: "normal",
        recurrenceType: "one_off",
      }),
    ).rejects.toMatchObject({
      name: "PrescriptionsApiError",
      status: 400,
      code: "vet_requires_animal",
    });
  });

  it("addPrescriptionItem POSTs to /items and unwraps { item }", async () => {
    const f = mockFetchOnce(
      {
        item: {
          id: "it-1",
          prescriptionId: "rx-1",
          medicationName: "Doliprane",
          prescribedQuantity: 1,
          unit: "box",
        },
      },
      { status: 201 },
    );
    const out = await addPrescriptionItem("rx-1", {
      medicationCode: "3400930000000",
      medicationCodeSystem: "CIP13",
      medicationName: "Doliprane",
      prescribedQuantity: 1,
      unit: "box",
    });
    expect(out.id).toBe("it-1");
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/prescriptions/rx-1/items");
    expect((init as RequestInit).method).toBe("POST");
  });

  it("addPrescriptionItem maps invalid_prescribed_quantity error", async () => {
    mockFetchOnce(
      {
        error: "prescribedQuantity must be a positive number.",
        code: "invalid_prescribed_quantity",
      },
      { status: 400 },
    );
    await expect(
      addPrescriptionItem("rx-1", {
        medicationCode: "3400930000000",
        medicationCodeSystem: "CIP13",
        medicationName: "Doliprane",
        prescribedQuantity: 0,
        unit: "box",
      }),
    ).rejects.toMatchObject({
      code: "invalid_prescribed_quantity",
      status: 400,
    });
  });

  it("updatePrescriptionDraft PATCHes the body and unwraps { prescription }", async () => {
    const f = mockFetchOnce({
      prescription: { id: "rx-1", status: "draft" },
    });
    await updatePrescriptionDraft("rx-1", {
      prescriptionType: "secure",
      clinicalContext: "Renewed protocol",
    });
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/prescriptions/rx-1");
    expect((init as RequestInit).method).toBe("PATCH");
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.prescriptionType).toBe("secure");
    expect(body.clinicalContext).toBe("Renewed protocol");
  });

  it("cancelPrescriptionDraft sends cancellationReason via PATCH", async () => {
    const f = mockFetchOnce({
      prescription: { id: "rx-1", status: "cancelled" },
    });
    const out = await cancelPrescriptionDraft("rx-1", "switched medication");
    expect(out.status).toBe("cancelled");
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/prescriptions/rx-1");
    expect((init as RequestInit).method).toBe("PATCH");
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body).toEqual({ cancellationReason: "switched medication" });
    // The frontend MUST NOT send a status field — server stamps it.
    expect(body.status).toBeUndefined();
  });

  it("cancelPrescriptionDraft maps prescription_not_editable", async () => {
    mockFetchOnce(
      {
        error: "Prescription is in status \"signed\" and cannot be edited.",
        code: "prescription_not_editable",
      },
      { status: 409 },
    );
    await expect(
      cancelPrescriptionDraft("rx-1", "switched medication"),
    ).rejects.toMatchObject({
      code: "prescription_not_editable",
      status: 409,
    });
  });
});
