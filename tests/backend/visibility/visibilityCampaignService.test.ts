import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { VisibilityCampaignService } from "../../../backend/modules/visibility/services/visibilityCampaignService.ts";
import { VisibilityServiceError } from "../../../backend/modules/visibility/services/errors.ts";
import type { VisibilityCampaign } from "../../../backend/modules/visibility/types/visibilityCampaign.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function mockCampaign(overrides: Partial<VisibilityCampaign> = {}): VisibilityCampaign {
  const now = new Date().toISOString();
  return {
    id: "camp-1",
    name: "Test",
    description: null,
    ownerTenantId: null,
    ownerUserId: null,
    ownerType: "platform",
    campaignType: "featured_profile",
    targetEntityType: "pharmacy",
    targetEntityId: null,
    geographyJson: null,
    categories: null,
    startAt: now,
    endAt: new Date(Date.now() + 86400000).toISOString(),
    status: "draft",
    label: "featured",
    boostWeight: 1.1,
    maxImpressions: null,
    maxClicks: null,
    budgetCents: null,
    currency: "EUR",
    metadata: {},
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

Deno.test("rejects boost_weight above cap on create", testOpts, async () => {
  const service = new VisibilityCampaignService({
    create: async () => mockCampaign(),
  } as never);
  await assertRejects(
    () =>
      service.create({
        name: "High boost",
        ownerType: "platform",
        campaignType: "featured_profile",
        targetEntityType: "pharmacy",
        startAt: new Date().toISOString(),
        endAt: new Date(Date.now() + 86400000).toISOString(),
        label: "featured",
        boostWeight: 2,
      }),
    VisibilityServiceError,
  );
});

Deno.test("rejects doctor paid rank template metadata", testOpts, async () => {
  const service = new VisibilityCampaignService({
    create: async () => mockCampaign(),
  } as never);
  await assertRejects(
    () =>
      service.create({
        name: "Bad",
        ownerType: "platform",
        campaignType: "featured_profile",
        targetEntityType: "pharmacy",
        startAt: new Date().toISOString(),
        endAt: new Date(Date.now() + 86400000).toISOString(),
        label: "featured",
        metadata: { template_key: "doctor_paid_rank_first" },
      }),
    VisibilityServiceError,
  );
});

Deno.test("activate moves status to active", testOpts, async () => {
  let status = "draft";
  const service = new VisibilityCampaignService({
    getById: async () => mockCampaign({ status: status as VisibilityCampaign["status"] }),
    setStatus: async (_id: string, s: VisibilityCampaign["status"]) => {
      status = s;
      return mockCampaign({ status: s });
    },
  } as never);
  const row = await service.activate("camp-1");
  assertEquals(row.status, "active");
});
