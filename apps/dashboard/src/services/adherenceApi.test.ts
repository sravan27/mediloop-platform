/* @vitest-environment node */
/**
 * Frontend PR 3 — wire-shape contract tests for `adherenceApi`.
 *
 *   - URL construction for `/latest` and `/snapshots`
 *   - planId is URL-encoded
 *   - `{ snapshot }` and `{ snapshots }` envelopes are unwrapped
 *   - `null` snapshot is preserved (not coerced)
 *   - non-2xx responses surface as PrescriptionsApiError with code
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

import { getLatestSnapshot, listSnapshotHistory } from "./adherenceApi";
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

describe("adherenceApi", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  // -------------------------------------------------------------------------
  // getLatestSnapshot
  // -------------------------------------------------------------------------

  it("getLatestSnapshot hits the correct URL and URL-encodes the planId", async () => {
    const f = mockFetchOnce({ snapshot: null });
    await getLatestSnapshot("plan with/slash");
    const url = f.mock.calls[0]?.[0] as string;
    expect(url).toBe(
      "http://api.test/api/adherence/plans/plan%20with%2Fslash/latest",
    );
  });

  it("getLatestSnapshot returns null when the backend has no snapshot", async () => {
    mockFetchOnce({ snapshot: null });
    const out = await getLatestSnapshot("p1");
    expect(out).toBeNull();
  });

  it("getLatestSnapshot maps 404 plan_not_found to PrescriptionsApiError", async () => {
    mockFetchOnce(
      { error: "Recurring plan does not exist.", code: "plan_not_found" },
      { status: 404 },
    );
    await expect(getLatestSnapshot("p-x")).rejects.toMatchObject({
      name: "PrescriptionsApiError",
      status: 404,
      code: "plan_not_found",
    });
  });

  it("getLatestSnapshot unwraps a non-null snapshot envelope", async () => {
    mockFetchOnce({
      snapshot: {
        id: "s1",
        recurringPlanId: "p1",
        prescriptionId: "rx1",
        prescriptionItemId: "it1",
        patientId: "pt1",
        animalId: null,
        triggeredByEvent: "delivery.completed",
        triggeredByOutboxId: null,
        consecutiveLowCycles: 0,
        refillTimingScore: 90,
        refillCompletionScore: 100,
        doseConfirmationScore: null,
        clinicalSignalScore: null,
        adherenceScore: 96,
        adherenceRiskLevel: "green",
        componentsJson: {
          componentsPresent: ["timing", "completion"],
          components: {},
          weightsApplied: { timing: 0.4, completion: 0.6 },
        },
        isPrn: false,
        severeRiskTriggered: false,
        windowStartDate: "2026-04-01",
        windowEndDate: "2026-05-01",
        createdAt: "2026-05-13T00:00:00.000Z",
      },
    });
    const out = await getLatestSnapshot("p1");
    expect(out?.id).toBe("s1");
    expect(out?.adherenceScore).toBe(96);
  });

  // -------------------------------------------------------------------------
  // listSnapshotHistory
  // -------------------------------------------------------------------------

  it("listSnapshotHistory forwards limit to the query string", async () => {
    const f = mockFetchOnce({ snapshots: [] });
    await listSnapshotHistory("p1", { limit: 5 });
    const u = new URL(f.mock.calls[0]?.[0] as string);
    expect(u.pathname).toBe("/api/adherence/plans/p1/snapshots");
    expect(u.searchParams.get("limit")).toBe("5");
  });

  it("listSnapshotHistory omits limit when not provided", async () => {
    const f = mockFetchOnce({ snapshots: [] });
    await listSnapshotHistory("p1");
    const u = new URL(f.mock.calls[0]?.[0] as string);
    expect(u.searchParams.has("limit")).toBe(false);
  });

  it("listSnapshotHistory unwraps { snapshots }", async () => {
    mockFetchOnce({
      snapshots: [
        { id: "s1" } as unknown,
        { id: "s2" } as unknown,
      ],
    });
    const out = await listSnapshotHistory("p1");
    expect(out).toHaveLength(2);
  });

  it("listSnapshotHistory surfaces 500s as PrescriptionsApiError", async () => {
    mockFetchOnce({ error: "Internal Server Error" }, { status: 500 });
    await expect(listSnapshotHistory("p1")).rejects.toBeInstanceOf(
      PrescriptionsApiError,
    );
  });
});
