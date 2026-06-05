/**
 * PR-21 — Marketplace supplier advertising tests.
 */

import {
  assert,
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import {
  MarketplaceAdCampaignError,
  MarketplaceAdCampaignService,
  _resetMarketplaceAdCampaignServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplaceAdCampaignService.ts";
import {
  MarketplacePublicAdPlacementService,
  _resetMarketplacePublicAdPlacementServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplacePublicAdPlacementService.ts";
import type { MarketplaceSellerActor } from "../../../backend/modules/marketplace/types/sellerFulfilment.ts";
import { simulateSupplierStockPayload } from "../../utils/supplierStockScenarioHelpers.ts";
import { TestDb } from "../../utils/testDb.ts";

const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_150_marketplace_advertising.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();
const campaignService = new MarketplaceAdCampaignService();
const placementService = new MarketplacePublicAdPlacementService();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const adTest = (
  name: string,
  fn: (t: Deno.TestContext) => void | Promise<void>,
) =>
  Deno.test({
    name,
    ignore: !hasDatabaseUrl,
    sanitizeResources: false,
    sanitizeOps: false,
  }, fn);

async function tableExists(schema: string, table: string): Promise<boolean> {
  const rows = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = $1 AND table_name = $2
     ) AS ok`,
    [schema, table],
  );
  return Boolean(rows[0]?.ok);
}

async function applyMigrationsIfNeeded(): Promise<void> {
  for (const path of MIGRATIONS) {
    const name = path.split(/[/\\]/).pop() ?? path;
    const sql = await Deno.readTextFile(path);
    if (name.includes("150")) {
      if (!(await tableExists("marketplace", "ad_campaigns"))) {
        await testDb.query(sql);
      }
    }
  }
}

function supplierActor(tenantId: string): MarketplaceSellerActor {
  return {
    userId: crypto.randomUUID(),
    tenantId,
    membershipId: crypto.randomUUID(),
    tenantType: "supplier",
    role: "supplier_admin",
  };
}

async function seedSupplierListing(): Promise<{
  supplierTenantId: string;
  listingId: string;
}> {
  const fixture = await simulateSupplierStockPayload(testDb, {
    availableQuantity: 25,
    availabilityStatus: "available",
  });
  if (fixture.payloadRejected) {
    throw new Error("Failed to seed supplier listing");
  }
  return {
    supplierTenantId: fixture.supplierTenantId,
    listingId: fixture.listingId,
  };
}

function campaignWindow() {
  const start = new Date(Date.now() - 60_000);
  const end = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  return { startAt: start.toISOString(), endAt: end.toISOString() };
}

adTest("Marketplace ad campaigns - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  _resetMarketplaceAdCampaignServiceForTests();
  _resetMarketplacePublicAdPlacementServiceForTests();
});

adTest("supplier creates campaign", async () => {
  const { supplierTenantId, listingId } = await seedSupplierListing();
  const actor = supplierActor(supplierTenantId);
  const window = campaignWindow();

  const created = await campaignService.createCampaign(actor, {
    name: "Featured summer",
    campaignType: "featured_product",
    listingIds: [listingId],
    startAt: window.startAt,
    endAt: window.endAt,
    status: "active",
  });

  assertEquals(created.name, "Featured summer");
  assertEquals(created.campaignType, "featured_product");
  assertEquals(created.status, "active");
  assertEquals(created.products.length, 1);
  assertEquals(created.products[0].listingId, listingId);
  assertEquals(created.totalBudgetAmount, 4900);
});

adTest("supplier cannot manage another supplier campaign", async () => {
  const supplierA = await seedSupplierListing();
  const supplierB = await seedSupplierListing();
  const actorA = supplierActor(supplierA.supplierTenantId);
  const actorB = supplierActor(supplierB.supplierTenantId);
  const window = campaignWindow();

  const created = await campaignService.createCampaign(actorA, {
    name: "Supplier A campaign",
    campaignType: "search_boost",
    listingIds: [supplierA.listingId],
    startAt: window.startAt,
    endAt: window.endAt,
    status: "draft",
  });

  await assertRejects(
    () => campaignService.getCampaign(actorB, created.id),
    MarketplaceAdCampaignError,
    "Campaign not found.",
  );

  await assertRejects(
    () => campaignService.updateCampaign(actorB, created.id, { name: "Hijacked" }),
    MarketplaceAdCampaignError,
    "Campaign not found.",
  );

  await assertRejects(
    () => campaignService.deleteCampaign(actorB, created.id),
    MarketplaceAdCampaignError,
    "Campaign not found.",
  );
});

adTest("sponsored products appear in public placements", async () => {
  const { supplierTenantId, listingId } = await seedSupplierListing();
  const actor = supplierActor(supplierTenantId);
  const window = campaignWindow();

  await campaignService.createCampaign(actor, {
    name: "Homepage promo",
    campaignType: "homepage_banner",
    listingIds: [listingId],
    startAt: window.startAt,
    endAt: window.endAt,
    status: "active",
  });

  const { items } = await placementService.listPlacements({
    placement: "homepage",
    limit: 10,
  });

  assert(items.some((item) => item.listingId === listingId));
  assertEquals(items.find((item) => item.listingId === listingId)?.sponsoredLabel, "Promoted");
});

adTest("impression is recorded", async () => {
  const { supplierTenantId, listingId } = await seedSupplierListing();
  const actor = supplierActor(supplierTenantId);
  const window = campaignWindow();

  const campaign = await campaignService.createCampaign(actor, {
    name: "Track impressions",
    campaignType: "search_boost",
    listingIds: [listingId],
    startAt: window.startAt,
    endAt: window.endAt,
    status: "active",
  });

  await placementService.recordImpression({
    campaignId: campaign.id,
    listingId,
    placement: "search",
  });

  const rows = await testDb.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM marketplace.ad_impressions
     WHERE campaign_id = $1::uuid AND listing_id = $2::uuid AND placement = 'search'`,
    [campaign.id, listingId],
  );
  assertEquals(rows[0].n, 1);
});

adTest("click is recorded", async () => {
  const { supplierTenantId, listingId } = await seedSupplierListing();
  const actor = supplierActor(supplierTenantId);
  const window = campaignWindow();

  const campaign = await campaignService.createCampaign(actor, {
    name: "Track clicks",
    campaignType: "featured_product",
    listingIds: [listingId],
    startAt: window.startAt,
    endAt: window.endAt,
    status: "active",
  });

  await placementService.recordClick({
    campaignId: campaign.id,
    listingId,
  });

  const rows = await testDb.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM marketplace.ad_clicks
     WHERE campaign_id = $1::uuid AND listing_id = $2::uuid`,
    [campaign.id, listingId],
  );
  assertEquals(rows[0].n, 1);
});

adTest("analytics aggregate correctly", async () => {
  const { supplierTenantId, listingId } = await seedSupplierListing();
  const actor = supplierActor(supplierTenantId);
  const window = campaignWindow();

  const campaign = await campaignService.createCampaign(actor, {
    name: "Analytics campaign",
    campaignType: "featured_category",
    listingIds: [listingId],
    startAt: window.startAt,
    endAt: window.endAt,
    status: "active",
  });

  await placementService.recordImpression({
    campaignId: campaign.id,
    listingId,
    placement: "category",
  });
  await placementService.recordImpression({
    campaignId: campaign.id,
    listingId,
    placement: "category",
  });
  await placementService.recordClick({
    campaignId: campaign.id,
    listingId,
  });

  const summary = await campaignService.getAnalyticsSummary(actor);
  assertEquals(summary.activeCampaigns, 1);
  assertEquals(summary.totalImpressions, 2);
  assertEquals(summary.totalClicks, 1);
  assertEquals(summary.ctr, 0.5);
});

adTest("analytics do not expose patient data", async () => {
  const { supplierTenantId, listingId } = await seedSupplierListing();
  const actor = supplierActor(supplierTenantId);
  const window = campaignWindow();

  const campaign = await campaignService.createCampaign(actor, {
    name: "Privacy campaign",
    campaignType: "search_boost",
    listingIds: [listingId],
    startAt: window.startAt,
    endAt: window.endAt,
    status: "active",
  });

  await placementService.recordImpression({
    campaignId: campaign.id,
    listingId,
    placement: "search",
  });

  const summary = await campaignService.getAnalyticsSummary(actor);
  const serialized = JSON.stringify(summary);
  assert(!serialized.includes("customerProfileId"));
  assert(!serialized.includes("patient"));
  assert(!serialized.includes("clinical"));
});

adTest("campaign creation rejects clinical targeting fields", async () => {
  const { supplierTenantId, listingId } = await seedSupplierListing();
  const actor = supplierActor(supplierTenantId);
  const window = campaignWindow();

  const created = await campaignService.createCampaign(actor, {
    name: "No targeting",
    campaignType: "featured_product",
    listingIds: [listingId],
    startAt: window.startAt,
    endAt: window.endAt,
    status: "draft",
    healthCondition: "diabetes",
    prescriptionTargeting: true,
    patientSegment: "chronic",
  });

  const row = await testDb.query<Record<string, unknown>>(
    `SELECT campaign_type, status FROM marketplace.ad_campaigns WHERE id = $1::uuid`,
    [created.id],
  );
  assertEquals(row[0].campaign_type, "featured_product");
  assertEquals(row[0].status, "draft");

  const columns = await testDb.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'marketplace' AND table_name = 'ad_campaigns'`,
  );
  const names = columns.map((c) => c.column_name);
  assert(!names.some((name) => name.includes("health")));
  assert(!names.some((name) => name.includes("patient")));
  assert(!names.some((name) => name.includes("clinical")));
  assert(!names.some((name) => name.includes("prescription")));
});

adTest("campaign expiry works", async () => {
  const { supplierTenantId, listingId } = await seedSupplierListing();
  const actor = supplierActor(supplierTenantId);

  const created = await campaignService.createCampaign(actor, {
    name: "Expired campaign",
    campaignType: "search_boost",
    listingIds: [listingId],
    startAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    endAt: new Date(Date.now() - 60_000).toISOString(),
    status: "active",
  });

  const refreshed = await campaignService.getCampaign(actor, created.id);
  assertEquals(refreshed.status, "expired");

  const { items } = await placementService.listPlacements({
    placement: "search",
    limit: 20,
  });
  assert(!items.some((item) => item.campaignId === created.id));
});
