/* @vitest-environment node */
/**
 * Frontend PR 8 — wire-shape contract tests for the recurringApi
 * write actions (refill approve / reject + plan lifecycle).
 *
 * Same setup pattern as `recurringApi.test.ts`:
 *   - mock `@/lib/activeContext` so the base URL + auth headers
 *     are deterministic
 *   - mock `globalThis.fetch` per test
 *   - assert URL, method, body, response unwrapping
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
  approveRefillRequest,
  cancelRecurringPlan,
  endRecurringPlan,
  pauseRecurringPlan,
  rejectRefillRequest,
  resumeRecurringPlan,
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

function readInitBody(init: RequestInit | undefined): unknown {
  if (!init?.body) return null;
  if (typeof init.body === "string") return JSON.parse(init.body);
  return null;
}

const REFILL = {
  id: "refill-1",
  recurringPlanId: "plan-1",
  prescriptionItemId: "item-1",
  patientId: "patient-1",
  triggeredBy: "patient" as const,
  status: "approved" as const,
  pharmacyTenantId: null,
  resultingOrderId: null,
  doctorDecisionUserId: "doctor-1",
  doctorDecisionAt: "2026-05-14T09:00:00.000Z",
  doctorRejectionReason: null,
  createdAt: "2026-05-14T08:00:00.000Z",
  updatedAt: "2026-05-14T09:00:00.000Z",
};

const PLAN = {
  id: "plan-1",
  prescriptionId: "rx-1",
  prescriptionItemId: "item-1",
  patientId: "patient-1",
  cycleType: "monthly" as const,
  cycleDays: null,
  status: "paused" as const,
  totalAllowedRefills: 6,
  refillsUsed: 2,
  nextEligibleRefillDate: "2026-06-01",
  startDate: "2026-01-01",
  endDate: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-05-14T09:00:00.000Z",
};

describe("recurringApi (write actions)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  // ------------------------------------------------------------------
  // approveRefillRequest
  // ------------------------------------------------------------------

  it("approveRefillRequest POSTs an empty body by default", async () => {
    const f = mockFetchOnce({ request: REFILL });
    const out = await approveRefillRequest("refill-1");
    expect(out).toEqual({ request: REFILL });
    const url = f.mock.calls[0]?.[0] as string;
    const init = f.mock.calls[0]?.[1] as RequestInit;
    expect(url).toBe("http://api.test/api/refill-requests/refill-1/approve");
    expect(init.method).toBe("POST");
    expect(readInitBody(init)).toEqual({});
  });

  it("approveRefillRequest passes pharmacyTenantId when provided", async () => {
    const f = mockFetchOnce({ request: REFILL });
    await approveRefillRequest("refill-1", { pharmacyTenantId: "pharm-2" });
    const init = f.mock.calls[0]?.[1] as RequestInit;
    expect(readInitBody(init)).toEqual({ pharmacyTenantId: "pharm-2" });
  });

  it("approveRefillRequest surfaces invalid_request_status (409)", async () => {
    mockFetchOnce(
      {
        error: "Cannot approve.",
        code: "invalid_request_status",
      },
      { status: 409 },
    );
    await expect(approveRefillRequest("refill-1")).rejects.toMatchObject({
      status: 409,
      code: "invalid_request_status",
    });
  });

  it("approveRefillRequest rejects with PrescriptionsApiError on 403 wrong-tenant", async () => {
    mockFetchOnce(
      { error: "Not in tenant.", code: "refill_request_not_found" },
      { status: 404 },
    );
    await expect(approveRefillRequest("refill-1")).rejects.toBeInstanceOf(
      PrescriptionsApiError,
    );
  });

  // ------------------------------------------------------------------
  // rejectRefillRequest
  // ------------------------------------------------------------------

  it("rejectRefillRequest POSTs the reason in the body", async () => {
    const f = mockFetchOnce({
      request: { ...REFILL, status: "rejected", doctorRejectionReason: "wait" },
    });
    const out = await rejectRefillRequest("refill-1", { reason: "wait" });
    expect(out.status).toBe("rejected");
    const init = f.mock.calls[0]?.[1] as RequestInit;
    expect(readInitBody(init)).toEqual({ reason: "wait" });
  });

  it("rejectRefillRequest surfaces missing_rejection_reason (400)", async () => {
    mockFetchOnce(
      { error: "Reason required.", code: "missing_rejection_reason" },
      { status: 400 },
    );
    await expect(
      rejectRefillRequest("refill-1", { reason: "" }),
    ).rejects.toMatchObject({
      status: 400,
      code: "missing_rejection_reason",
    });
  });

  // ------------------------------------------------------------------
  // Plan lifecycle
  // ------------------------------------------------------------------

  it("pauseRecurringPlan POSTs an empty body and returns the plan", async () => {
    const f = mockFetchOnce({ plan: PLAN });
    const out = await pauseRecurringPlan("plan-1");
    expect(out).toEqual(PLAN);
    const url = f.mock.calls[0]?.[0] as string;
    const init = f.mock.calls[0]?.[1] as RequestInit;
    expect(url).toBe("http://api.test/api/recurring-plans/plan-1/pause");
    expect(init.method).toBe("POST");
    // pause / resume don't send a reason — backend ignores it.
    expect(readInitBody(init)).toEqual({});
  });

  it("resumeRecurringPlan hits the resume endpoint", async () => {
    const f = mockFetchOnce({ plan: PLAN });
    await resumeRecurringPlan("plan-1");
    const url = f.mock.calls[0]?.[0] as string;
    expect(url).toBe("http://api.test/api/recurring-plans/plan-1/resume");
  });

  it("endRecurringPlan passes the optional reason", async () => {
    const f = mockFetchOnce({ plan: PLAN });
    await endRecurringPlan("plan-1", "treatment complete");
    const url = f.mock.calls[0]?.[0] as string;
    const init = f.mock.calls[0]?.[1] as RequestInit;
    expect(url).toBe("http://api.test/api/recurring-plans/plan-1/end");
    expect(readInitBody(init)).toEqual({ reason: "treatment complete" });
  });

  it("endRecurringPlan sends `{ reason: null }` when no reason supplied", async () => {
    const f = mockFetchOnce({ plan: PLAN });
    await endRecurringPlan("plan-1");
    const init = f.mock.calls[0]?.[1] as RequestInit;
    expect(readInitBody(init)).toEqual({ reason: null });
  });

  it("cancelRecurringPlan passes the optional reason", async () => {
    const f = mockFetchOnce({ plan: PLAN });
    await cancelRecurringPlan("plan-1", "wrong patient");
    const url = f.mock.calls[0]?.[0] as string;
    const init = f.mock.calls[0]?.[1] as RequestInit;
    expect(url).toBe("http://api.test/api/recurring-plans/plan-1/cancel");
    expect(readInitBody(init)).toEqual({ reason: "wrong patient" });
  });

  it("plan lifecycle surfaces invalid_plan_status (409)", async () => {
    mockFetchOnce(
      { error: "Cannot transition.", code: "invalid_plan_status" },
      { status: 409 },
    );
    await expect(pauseRecurringPlan("plan-1")).rejects.toMatchObject({
      status: 409,
      code: "invalid_plan_status",
    });
  });

  it("plan lifecycle surfaces 404 plan_not_found for cross-tenant access", async () => {
    mockFetchOnce(
      { error: "Plan does not exist.", code: "plan_not_found" },
      { status: 404 },
    );
    await expect(endRecurringPlan("plan-1")).rejects.toMatchObject({
      status: 404,
      code: "plan_not_found",
    });
  });

  it("url-encodes plan id and refill id", async () => {
    const f = mockFetchOnce({ plan: PLAN });
    await pauseRecurringPlan("plan with spaces/1");
    const url = f.mock.calls[0]?.[0] as string;
    expect(url).toBe(
      "http://api.test/api/recurring-plans/plan%20with%20spaces%2F1/pause",
    );

    const f2 = mockFetchOnce({ request: REFILL });
    await approveRefillRequest("refill/with%special");
    const url2 = f2.mock.calls[0]?.[0] as string;
    expect(url2).toBe(
      "http://api.test/api/refill-requests/refill%2Fwith%25special/approve",
    );
  });
});
