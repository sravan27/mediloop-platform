import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  listSubscriptionPlansByRole,
  resolveSubscriptionPlanRole,
} from "./subscriptionPlansApi";

describe("resolveSubscriptionPlanRole", () => {
  it("maps professional roles to catalog target_role", () => {
    expect(resolveSubscriptionPlanRole("doctor")).toBe("doctor");
    expect(resolveSubscriptionPlanRole("cabinet_owner")).toBe("doctor");
    expect(resolveSubscriptionPlanRole("pharmacist")).toBe("pharmacist");
    expect(resolveSubscriptionPlanRole("pharmacy_owner")).toBe("pharmacist");
    expect(resolveSubscriptionPlanRole("patient")).toBe("patient");
  });
});

describe("listSubscriptionPlansByRole", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            success: true,
            role: "doctor",
            plans: [
              {
                id: "p1",
                key: "doctor_solo",
                name: "Solo",
                description: null,
                monthly_price_cents: 2900,
                annual_price_cents: null,
                status: "active",
                is_public: true,
                display_order: 1,
                target_role: "doctor",
                metadata: { target_role: "doctor" },
                displayFeatures: ["Feature A"],
                displayServices: [],
                technicalFeatures: [],
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls the public plans endpoint with role query", async () => {
    const plans = await listSubscriptionPlansByRole("doctor");
    expect(plans).toHaveLength(1);
    expect(plans[0]?.key).toBe("doctor_solo");
    const fetchMock = vi.mocked(fetch);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain("/api/subscriptions/plans?");
    expect(url).toContain("role=doctor");
  });
});
