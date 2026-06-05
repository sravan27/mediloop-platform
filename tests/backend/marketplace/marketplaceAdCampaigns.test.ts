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
  MarketplaceCartError,
  MarketplaceCartService,
} from "../../../backend/modules/marketplace/services/marketplaceCartService.ts";
import {
  MarketplacePublicAdPlacementService,
  _resetMarketplacePublicAdPlacementServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplacePublicAdPlacementService.ts";
import { resolvePublicListingById } from "../../../backend/modules/marketplace/services/marketplacePublicListingResolver.ts";
import type { MarketplaceSellerActor } from "../../../backend/modules/marketplace/types/sellerFulfilment.ts";
import { simulateSupplierStockPayload } from "../../utils/supplierStockScenarioHelpers.ts";
import { TestDb } from "../../utils/testDb.ts";

const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_138_marketplace_carts.sql",
  "migration_150_marketplace_advertising.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();
const campaignService = new MarketplaceAdCampaignService();
const placementService = new MarketplacePublicAdPlacementService();
const cartService = new MarketplaceCartService();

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
      continue;
    }
    if (name.includes("138")) {
      if (!(await tableExists("marketplace", "carts"))) await testDb.query(sql);
      continue;
    }
    if (name.includes("136")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (SELECT 1 FROM public.roles WHERE name = 'marketplace_customer') AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(sql);
      continue;
    }
    if (name.includes("135")) {
      if (!(await tableExists("marketplace", "customer_profiles"))) {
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

async function seedBlockedRxListing(): Promise<{
  pharmacyTenantId: string;
  listingId: string;
}> {
  const tenantRows = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (name, schema, domain, tenant_type, is_active)
     VALUES ($1, $2, $3, 'pharmacy', true)
     RETURNING id::text AS id`,
    [
      `Ad Safety Rx Pharmacy ${Date.now()}`,
      `pharm_ad_rx_${Date.now()}`,
      `ad-rx-${Date.now()}.internal`,
    ],
  );
  const pharmacyTenantId = tenantRows[0].id;

  const stockRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_stock_items (
       pharmacy_tenant_id, medication_code, medication_code_system, medication_name,
       quantity_available, availability_status, sale_price, prescription_required
     ) VALUES ($1::uuid, 'AD-RX-001', 'internal', 'Ad Safety Rx Product', 10, 'in_stock', 20.00, true)
     RETURNING id::text AS id`,
    [pharmacyTenantId],
  );

  const listingRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_marketplace_listings (
       pharmacy_tenant_id, stock_item_id, regulatory_type, public_title, public_price,
       currency, status, visibility, compliance_status, is_publicly_visible, published_at
     ) VALUES ($1::uuid, $2::uuid, 'prescription_required', 'Ad Safety Rx Listing', 20.00, 'EUR',
       'published', 'public', 'blocked_rx', false, now())
     RETURNING id::text AS id`,
    [pharmacyTenantId, stockRows[0].id],
  );

  return { pharmacyTenantId, listingId: listingRows[0].id };
}

async function forceActiveCampaignForListing(
  sellerTenantId: string,
  listingId: string,
  campaignType: "search_boost" | "featured_category" | "homepage_banner",
): Promise<string> {
  const window = campaignWindow();
  const inserted = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.ad_campaigns (
       seller_tenant_id, name, campaign_type, status, start_at, end_at, total_budget_amount
     ) VALUES ($1::uuid, 'Forced unsafe campaign', $2, 'active', $3, $4, 4900)
     RETURNING id::text AS id`,
    [sellerTenantId, campaignType, window.startAt, window.endAt],
  );
  const campaignId = inserted[0].id;
  await testDb.execute(
    `INSERT INTO marketplace.ad_campaign_products (campaign_id, listing_id)
     VALUES ($1::uuid, $2::uuid)`,
    [campaignId, listingId],
  );
  return campaignId;
}

async function createBuyer(): Promise<{ userId: string }> {
  const email = `ad-safety-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword("AdSafety!@#456");

  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, 'Ad Safety Buyer', 'patient', r.id, true, true
     FROM public.roles r WHERE r.name = 'patient' LIMIT 1
     RETURNING id::text AS id`,
    [email, hash],
  );
  const userId = users[0].id;

  await testDb.execute(
    `INSERT INTO marketplace.customer_profiles (user_id, profile_origin, display_name)
     VALUES ($1::uuid, 'public_signup', 'Ad Safety Buyer')`,
    [userId],
  );

  return { userId };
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

adTest("advertising safety boundary - ineligible Rx listing forced on campaign", async () => {
  const { pharmacyTenantId, listingId } = await seedBlockedRxListing();
  const { userId } = await createBuyer();

  await forceActiveCampaignForListing(pharmacyTenantId, listingId, "search_boost");
  await forceActiveCampaignForListing(pharmacyTenantId, listingId, "featured_category");
  await forceActiveCampaignForListing(pharmacyTenantId, listingId, "homepage_banner");

  const snapshot = await resolvePublicListingById(listingId);
  assertEquals(snapshot, null);

  for (const placement of ["search", "category", "homepage"] as const) {
    const { items } = await placementService.listPlacements({
      placement,
      category: placement === "category" ? "wellness" : undefined,
      limit: 50,
    });
    assert(
      !items.some((item) => item.listingId === listingId),
      `ineligible listing must not appear in ${placement} placements`,
    );
  }

  await assertRejects(
    () => cartService.addItem(userId, listingId, 1),
    MarketplaceCartError,
    "Listing is not available for public marketplace cart",
  );

  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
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
