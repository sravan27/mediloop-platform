/* @vitest-environment node */
/**
 * Frontend PR 9 — wire-shape contract tests for the dose-confirmation
 * client functions in `adherenceApi.ts`.
 *
 * Same setup pattern as `recurringApi.writes.test.ts`:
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
  createDoseConfirmation,
  listDoseConfirmations,
  type ApiDoseConfirmation,
} from "./adherenceApi";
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

const ROW: ApiDoseConfirmation = {
  id: "dc-1",
  recurringPlanId: "plan-1",
  prescriptionItemId: "item-1",
  patientId: "patient-1",
  animalId: null,
  scheduledAt: null,
  confirmedAt: "2026-05-14T18:00:00.000Z",
  action: "taken",
  note: null,
  source: "patient_app",
  createdAt: "2026-05-14T18:00:00.000Z",
};

beforeEach(() => {
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  vi.restoreAllMocks();
  globalThis.fetch = originalFetch;
});

describe("createDoseConfirmation", () => {
  it("POSTs to /api/adherence/dose-confirmations with the expected JSON body", async () => {
    const spy = mockFetchOnce(
      { doseConfirmation: ROW },
      { status: 201 },
    );
    const row = await createDoseConfirmation({
      recurringPlanId: "plan-1",
      action: "taken",
      note: "felt fine",
    });
    expect(row).toEqual(ROW);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/api/adherence/dose-confirmations");
    expect(init.method).toBe("POST");
    expect(readInitBody(init)).toEqual({
      recurringPlanId: "plan-1",
      action: "taken",
      note: "felt fine",
    });
    const headers = init.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/json");
    expect(headers["Authorization"]).toBe("Bearer test-jwt");
  });

  it("preserves null note + omitted scheduledAt/confirmedAt", async () => {
    const spy = mockFetchOnce({ doseConfirmation: ROW }, { status: 201 });
    await createDoseConfirmation({
      recurringPlanId: "plan-1",
      action: "skipped",
      note: null,
    });
    const [, init] = spy.mock.calls[0] as [string, RequestInit];
    const parsed = readInitBody(init) as Record<string, unknown>;
    expect(parsed.recurringPlanId).toBe("plan-1");
    expect(parsed.action).toBe("skipped");
    expect(parsed.note).toBeNull();
    expect(parsed).not.toHaveProperty("scheduledAt");
    expect(parsed).not.toHaveProperty("confirmedAt");
  });

  it("surfaces backend error codes via PrescriptionsApiError", async () => {
    mockFetchOnce(
      { error: "Only patients can log a dose confirmation.", code: "role_cannot_log_dose" },
      { status: 403 },
    );
    await expect(
      createDoseConfirmation({
        recurringPlanId: "plan-1",
        action: "taken",
      }),
    ).rejects.toBeInstanceOf(PrescriptionsApiError);

    mockFetchOnce(
      { error: "invalid", code: "invalid_action" },
      { status: 400 },
    );
    try {
      await createDoseConfirmation({
        recurringPlanId: "plan-1",
        // @ts-expect-error — intentionally invalid action
        action: "bogus",
      });
      throw new Error("expected rejection");
    } catch (err) {
      expect(err).toBeInstanceOf(PrescriptionsApiError);
      expect((err as PrescriptionsApiError).code).toBe("invalid_action");
      expect((err as PrescriptionsApiError).status).toBe(400);
    }
  });
});

describe("listDoseConfirmations", () => {
  it("GETs the plan timeline URL and unwraps `doseConfirmations`", async () => {
    const spy = mockFetchOnce(
      { doseConfirmations: [ROW] },
      { status: 200 },
    );
    const rows = await listDoseConfirmations("plan-1");
    expect(rows).toEqual([ROW]);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "http://api.test/api/adherence/plans/plan-1/dose-confirmations",
    );
    expect(init.method).toBe("GET");
    expect(init.body).toBeUndefined();
  });

  it("encodes the planId and appends `limit` when provided", async () => {
    const spy = mockFetchOnce({ doseConfirmations: [] }, { status: 200 });
    await listDoseConfirmations("plan/with/slash", { limit: 25 });
    const [url] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "http://api.test/api/adherence/plans/plan%2Fwith%2Fslash/dose-confirmations?limit=25",
    );
  });

  it("surfaces 404 plan_not_found as PrescriptionsApiError", async () => {
    mockFetchOnce(
      { error: "Recurring plan does not exist.", code: "plan_not_found" },
      { status: 404 },
    );
    await expect(listDoseConfirmations("plan-x")).rejects.toBeInstanceOf(
      PrescriptionsApiError,
    );
  });
});
