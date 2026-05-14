/* @vitest-environment node */
/**
 * Frontend PR 3 — wire-shape contract tests for `recurringApi`.
 *
 * We don't hit the network. We assert:
 *   1. URLs are well-formed against `MEDILOOP_API_BASE`.
 *   2. Query-string encoding for the new role-aware list endpoints.
 *   3. The client unwraps `{ plans }` / `{ requests }` envelopes.
 *   4. Non-2xx responses surface as `PrescriptionsApiError`.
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
  listRecurringPlans,
  listRefillRequests,
} from "./recurringApi";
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

describe("recurringApi", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  // -------------------------------------------------------------------------
  // listRecurringPlans
  // -------------------------------------------------------------------------

  it("listRecurringPlans hits the correct URL with all params", async () => {
    const f = mockFetchOnce({ plans: [] });
    await listRecurringPlans({
      status: "active",
      limit: 25,
      patientId: "patient-1",
    });
    const url = f.mock.calls[0]?.[0] as string;
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe("http://api.test/api/recurring-plans");
    expect(u.searchParams.get("status")).toBe("active");
    expect(u.searchParams.get("limit")).toBe("25");
    expect(u.searchParams.get("patientId")).toBe("patient-1");
  });

  it("listRecurringPlans omits optional params when not supplied", async () => {
    const f = mockFetchOnce({ plans: [] });
    await listRecurringPlans();
    const u = new URL(f.mock.calls[0]?.[0] as string);
    expect(u.searchParams.has("status")).toBe(false);
    expect(u.searchParams.has("limit")).toBe(false);
    expect(u.searchParams.has("patientId")).toBe(false);
  });

  it("listRecurringPlans unwraps the { plans } envelope", async () => {
    mockFetchOnce({
      plans: [
        {
          id: "p1",
          prescriptionId: "rx1",
          prescriptionItemId: "it1",
          patientId: "pt1",
          cycleType: "monthly",
          cycleDays: null,
          totalAllowedRefills: 6,
          refillsUsed: 0,
          startDate: "2026-05-01",
          endDate: null,
          nextEligibleRefillDate: null,
          status: "active",
          requiresDoctorApprovalEachTime: true,
          notes: null,
          createdAt: "2026-05-01T00:00:00.000Z",
          updatedAt: "2026-05-01T00:00:00.000Z",
        },
      ],
    });
    const out = await listRecurringPlans();
    expect(out).toHaveLength(1);
    expect(out[0]?.id).toBe("p1");
  });

  it("listRecurringPlans maps 403 to PrescriptionsApiError(403, code)", async () => {
    mockFetchOnce(
      { error: "Your role cannot list recurring plans.", code: "role_cannot_list_plans" },
      { status: 403 },
    );
    await expect(listRecurringPlans()).rejects.toMatchObject({
      name: "PrescriptionsApiError",
      status: 403,
      code: "role_cannot_list_plans",
    });
  });

  it("listRecurringPlans maps 400 (active_tenant_required) cleanly", async () => {
    mockFetchOnce(
      { error: "Active tenant context required.", code: "active_tenant_required" },
      { status: 400 },
    );
    await expect(listRecurringPlans()).rejects.toBeInstanceOf(
      PrescriptionsApiError,
    );
  });

  // -------------------------------------------------------------------------
  // listRefillRequests
  // -------------------------------------------------------------------------

  it("listRefillRequests forwards recurringPlanId filter", async () => {
    const f = mockFetchOnce({ requests: [] });
    await listRefillRequests({
      recurringPlanId: "plan-1",
      status: "pending_doctor_approval",
      limit: 10,
    });
    const u = new URL(f.mock.calls[0]?.[0] as string);
    expect(u.origin + u.pathname).toBe("http://api.test/api/refill-requests");
    expect(u.searchParams.get("recurringPlanId")).toBe("plan-1");
    expect(u.searchParams.get("status")).toBe("pending_doctor_approval");
    expect(u.searchParams.get("limit")).toBe("10");
  });

  it("listRefillRequests unwraps { requests }", async () => {
    mockFetchOnce({
      requests: [
        {
          id: "r1",
          recurringPlanId: "plan-1",
          prescriptionItemId: "it1",
          patientId: "pt1",
          triggeredBy: "patient",
          status: "approved",
          pharmacyTenantId: "ph1",
          resultingOrderId: null,
          doctorDecisionUserId: "dr1",
          doctorDecisionAt: "2026-05-10T00:00:00.000Z",
          doctorRejectionReason: null,
          createdAt: "2026-05-10T00:00:00.000Z",
          updatedAt: "2026-05-10T00:00:00.000Z",
        },
      ],
    });
    const out = await listRefillRequests();
    expect(out).toHaveLength(1);
    expect(out[0]?.status).toBe("approved");
  });
});
