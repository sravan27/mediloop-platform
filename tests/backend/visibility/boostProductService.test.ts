import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { BoostProductService } from "../../../backend/modules/visibility/services/boostProductService.ts";
import type { BoostProduct } from "../../../backend/modules/visibility/types/boostProduct.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function mockProduct(overrides: Partial<BoostProduct> = {}): BoostProduct {
  const now = new Date().toISOString();
  return {
    id: "bp-1",
    key: "featured_pharmacy_profile",
    name: "Featured Pharmacy",
    description: "Test",
    ownerType: "pharmacy",
    targetEntityType: "pharmacy",
    campaignType: "featured_profile",
    visibilityTemplateKey: "featured_pharmacy_profile",
    label: "featured",
    priceCents: 4900,
    currency: "EUR",
    billingPeriod: "month",
    durationDays: 30,
    maxImpressions: null,
    maxClicks: null,
    boostWeight: 1.1,
    isActive: true,
    metadata: {},
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

Deno.test("listPublic delegates active-only filter to repository", testOpts, async () => {
  const service = new BoostProductService({
    list: async () => [mockProduct()],
    listAllAdmin: async () => [],
    getById: async () => null,
    update: async () => null,
  } as never);
  const items = await service.listPublic();
  assertEquals(items.length, 1);
});

Deno.test("listPublic filters inactive at repository layer", testOpts, async () => {
  let activeOnly: boolean | undefined;
  const service = new BoostProductService({
    list: async (f?: { activeOnly?: boolean }) => {
      activeOnly = f?.activeOnly;
      return [mockProduct()];
    },
  } as never);
  await service.listPublic({ ownerType: "pharmacy" });
  assertEquals(activeOnly, true);
});
