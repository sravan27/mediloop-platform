/**
 * Pharmacy marketplace entitlement — unit tests with stubbed subscription + repo.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacyMarketplaceEntitlementService } from "../../../backend/modules/prescriptions/services/pharmacyMarketplaceEntitlementService.ts";
import type { SubscriptionWithPlan } from "../../../backend/shared/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const TENANT = "66666666-6666-4666-8666-666666666666";

function planWithFeatures(
  features: Array<{ key: string; pivot_value: string; value_type: string }>,
): SubscriptionWithPlan {
  return {
    id: "sub-1",
    organization_id: TENANT,
    plan_id: "plan-1",
    status: "active",
    plan: {
      id: "plan-1",
      key: "pharmacist_pharma_max",
      name: "Pharma Max",
      features: features as never,
      services: [],
      marketing_items: [],
    } as never,
  } as unknown as SubscriptionWithPlan;
}

class StubEntitlementService extends PharmacyMarketplaceEntitlementService {
  constructor(
    private sub: SubscriptionWithPlan | null,
    private published = 0,
  ) {
    super(
      {
        getActiveSubscriptionByOrganization: () => Promise.resolve(this.sub),
      } as never,
      {
        countPublishedListings: () => Promise.resolve(this.published),
      } as never,
    );
  }
}

Deno.test("Pharma Max with publishing feature → enabled", testOpts, async () => {
  const svc = new StubEntitlementService(
    planWithFeatures([
      { key: "pharmacy_marketplace_publishing", pivot_value: "true", value_type: "boolean" },
      { key: "marketplace_listing_limit", pivot_value: "500", value_type: "integer" },
    ]),
  );
  const ent = await svc.getPharmacyMarketplaceEntitlements(TENANT);
  assertEquals(ent.enabled, true);
  assertEquals(ent.planName, "Pharma Max");
  assertEquals(ent.listingLimit, 500);
});

Deno.test("plan without publishing feature → plan_missing_feature", testOpts, async () => {
  const svc = new StubEntitlementService(
    planWithFeatures([]),
  );
  const ent = await svc.getPharmacyMarketplaceEntitlements(TENANT);
  assertEquals(ent.enabled, false);
  assertEquals(ent.reason, "plan_missing_feature");
});

Deno.test("no subscription → subscription_missing", testOpts, async () => {
  const svc = new StubEntitlementService(null);
  const ent = await svc.getPharmacyMarketplaceEntitlements(TENANT);
  assertEquals(ent.enabled, false);
  assertEquals(ent.reason, "subscription_missing");
});

Deno.test("inactive subscription → subscription_inactive", testOpts, async () => {
  const sub = planWithFeatures([
    { key: "pharmacy_marketplace_publishing", pivot_value: "true", value_type: "boolean" },
  ]);
  (sub as { status: string }).status = "canceled";
  const svc = new StubEntitlementService(sub);
  const ent = await svc.getPharmacyMarketplaceEntitlements(TENANT);
  assertEquals(ent.enabled, false);
  assertEquals(ent.reason, "subscription_inactive");
});

Deno.test("at listing limit → limit_reached", testOpts, async () => {
  const svc = new StubEntitlementService(
    planWithFeatures([
      { key: "pharmacy_marketplace_publishing", pivot_value: "true", value_type: "boolean" },
      { key: "marketplace_listing_limit", pivot_value: "2", value_type: "integer" },
    ]),
    2,
  );
  const ent = await svc.getPharmacyMarketplaceEntitlements(TENANT);
  assertEquals(ent.enabled, false);
  assertEquals(ent.reason, "limit_reached");
});
