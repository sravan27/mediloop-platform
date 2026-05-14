/* @vitest-environment node */
/**
 * Frontend PR 7 — wire-shape contract tests for `packagingApi`.
 *
 * Mirrors `pharmacyApi.test.ts`:
 *   - mock `@/lib/activeContext` so the base URL + auth headers
 *     are deterministic
 *   - mock `globalThis.fetch` per test
 *   - assert URL, HTTP method, body, headers, response unwrapping
 *   - assert non-2xx responses surface as `PrescriptionsApiError`
 *     with the backend's stable `code` preserved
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
  createPharmacyPackage,
  postDeliveryScan,
  sealPharmacyPackage,
} from "./packagingApi";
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

function readInitBody(init: RequestInit | undefined): unknown {
  if (!init?.body) return null;
  if (typeof init.body === "string") return JSON.parse(init.body);
  return null;
}

describe("packagingApi", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  // ------------------------------------------------------------------
  // createPharmacyPackage
  // ------------------------------------------------------------------

  it("createPharmacyPackage POSTs body and unwraps `package`", async () => {
    const pkg = {
      id: "pkg-1",
      orderId: "order-1",
      pharmacyTenantId: "pharm-1",
      packageReference: "MED-001",
      status: "created",
    };
    const f = mockFetchOnce({ package: pkg }, { status: 201 });
    const result = await createPharmacyPackage("order-1", {
      temperatureRequirement: "ambient",
      recipientName: "Jane",
    });

    expect(result).toEqual(pkg);
    const url = f.mock.calls[0]?.[0] as string;
    const init = f.mock.calls[0]?.[1] as RequestInit;
    expect(url).toBe("http://api.test/api/pharmacy/orders/order-1/packages");
    expect(init.method).toBe("POST");
    expect(readInitBody(init)).toEqual({
      temperatureRequirement: "ambient",
      recipientName: "Jane",
    });
  });

  it("createPharmacyPackage url-encodes the orderId", async () => {
    const f = mockFetchOnce({ package: { id: "pkg-1" } }, { status: 201 });
    await createPharmacyPackage("ord/with spaces");
    const url = f.mock.calls[0]?.[0] as string;
    expect(url).toBe(
      "http://api.test/api/pharmacy/orders/ord%2Fwith%20spaces/packages",
    );
  });

  it("createPharmacyPackage surfaces package_already_exists", async () => {
    mockFetchOnce(
      { error: "Package already exists.", code: "package_already_exists" },
      { status: 409 },
    );
    await expect(createPharmacyPackage("order-1")).rejects.toMatchObject({
      status: 409,
      code: "package_already_exists",
    });
  });

  it("createPharmacyPackage rejects with PrescriptionsApiError", async () => {
    mockFetchOnce(
      { error: "Not paid yet.", code: "invalid_order_status" },
      { status: 409 },
    );
    await expect(createPharmacyPackage("order-1")).rejects.toBeInstanceOf(
      PrescriptionsApiError,
    );
  });

  // ------------------------------------------------------------------
  // sealPharmacyPackage
  // ------------------------------------------------------------------

  it("sealPharmacyPackage POSTs body and returns full seal result", async () => {
    const sealResult = {
      package: { id: "pkg-1", status: "sealed" },
      delivery: { id: "del-1", status: "pending_assignment" },
      rawToken: "RAW-ABC123",
      qrPayload: "mediloop:RAW-ABC123",
      tokenExpiresAt: "2026-06-01T00:00:00.000Z",
    };
    const f = mockFetchOnce(sealResult);
    const result = await sealPharmacyPackage("pkg-1", {
      tamperEvidentSealCode: "SEAL-1",
    });

    expect(result).toEqual(sealResult);
    const url = f.mock.calls[0]?.[0] as string;
    const init = f.mock.calls[0]?.[1] as RequestInit;
    expect(url).toBe("http://api.test/api/pharmacy/packages/pkg-1/seal");
    expect(init.method).toBe("POST");
    expect(readInitBody(init)).toEqual({ tamperEvidentSealCode: "SEAL-1" });
  });

  it("sealPharmacyPackage surfaces package_already_sealed", async () => {
    mockFetchOnce(
      { error: "Already sealed.", code: "package_already_sealed" },
      { status: 409 },
    );
    await expect(sealPharmacyPackage("pkg-1")).rejects.toMatchObject({
      status: 409,
      code: "package_already_sealed",
    });
  });

  it("sealPharmacyPackage surfaces delivery_in_progress on re-seal failure", async () => {
    mockFetchOnce(
      { error: "In progress.", code: "delivery_in_progress" },
      { status: 409 },
    );
    await expect(sealPharmacyPackage("pkg-1")).rejects.toMatchObject({
      status: 409,
      code: "delivery_in_progress",
    });
  });

  it("sealPharmacyPackage surfaces token_ttl_exceeds_cap", async () => {
    mockFetchOnce(
      { error: "Too long.", code: "token_ttl_exceeds_cap" },
      { status: 400 },
    );
    await expect(
      sealPharmacyPackage("pkg-1", { tokenTtlDays: 365 }),
    ).rejects.toMatchObject({
      status: 400,
      code: "token_ttl_exceeds_cap",
    });
  });

  // ------------------------------------------------------------------
  // postDeliveryScan
  // ------------------------------------------------------------------

  it("postDeliveryScan sends the provider key in the right header", async () => {
    const f = mockFetchOnce({
      packageReference: "MED-001",
      deliveryStatus: "delivered",
      recipientType: "patient",
      recipientName: null,
      transitionedAt: "2026-05-14T11:00:00.000Z",
    });
    await postDeliveryScan("driver-key", {
      token: "tok-1",
      intent: "deliver",
      recipientType: "patient",
    });
    const init = f.mock.calls[0]?.[1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers["x-delivery-provider-key"]).toBe("driver-key");
    // No Authorization header — drivers are not Mediloop users.
    expect(headers["Authorization"]).toBeUndefined();
  });

  it("postDeliveryScan returns the minimal response", async () => {
    const success = {
      packageReference: "MED-001",
      deliveryStatus: "delivered",
      recipientType: "trusted_person",
      recipientName: "Neighbour",
      transitionedAt: "2026-05-14T11:00:00.000Z",
    };
    mockFetchOnce(success);
    const out = await postDeliveryScan("driver-key", {
      token: "tok-1",
      intent: "deliver",
    });
    expect(out).toEqual(success);
  });

  it("postDeliveryScan surfaces invalid_provider_key (401)", async () => {
    mockFetchOnce(
      { error: "Invalid key.", code: "invalid_provider_key" },
      { status: 401 },
    );
    await expect(
      postDeliveryScan("bad-key", { token: "t", intent: "pickup" }),
    ).rejects.toMatchObject({ status: 401, code: "invalid_provider_key" });
  });

  it("postDeliveryScan surfaces invalid_token (404)", async () => {
    mockFetchOnce(
      { error: "Bad token.", code: "invalid_token" },
      { status: 404 },
    );
    await expect(
      postDeliveryScan("k", { token: "t", intent: "pickup" }),
    ).rejects.toMatchObject({ status: 404, code: "invalid_token" });
  });

  it("postDeliveryScan surfaces token_expired (409)", async () => {
    mockFetchOnce(
      { error: "Expired.", code: "token_expired" },
      { status: 409 },
    );
    await expect(
      postDeliveryScan("k", { token: "t", intent: "deliver" }),
    ).rejects.toMatchObject({ status: 409, code: "token_expired" });
  });

  it("postDeliveryScan surfaces delivery_delivered (duplicate scan)", async () => {
    mockFetchOnce(
      { error: "Already delivered.", code: "delivery_delivered" },
      { status: 409 },
    );
    await expect(
      postDeliveryScan("k", { token: "t", intent: "deliver" }),
    ).rejects.toMatchObject({ status: 409, code: "delivery_delivered" });
  });
});
