/**
 * PR-17 — Supplier marketplace analytics tests.
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { MarketplaceCartService } from "../../../backend/modules/marketplace/services/marketplaceCartService.ts";
import { MarketplaceSavedProductService } from "../../../backend/modules/marketplace/services/marketplaceSavedProductService.ts";
import {
  MarketplaceSupplierAnalyticsService,
  _resetMarketplaceSupplierAnalyticsServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplaceSupplierAnalyticsService.ts";
import type { MarketplaceSellerActor } from "../../../backend/modules/marketplace/types/sellerFulfilment.ts";
import { simulateSupplierStockPayload } from "../../utils/supplierStockScenarioHelpers.ts";
import { TestDb } from "../../utils/testDb.ts";

const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_138_marketplace_carts.sql",
  "migration_139_marketplace_orders.sql",
  "migration_145_marketplace_product_reviews.sql",
  "migration_146_marketplace_saved_products.sql",
  "migration_147_marketplace_supplier_analytics_events.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();
const analyticsService = new MarketplaceSupplierAnalyticsService();
const cartService = new MarketplaceCartService();
const savedService = new MarketplaceSavedProductService();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const analyticsTest = (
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
    if (name.includes("147")) {
      if (!(await tableExists("marketplace", "supplier_analytics_events"))) {
        await testDb.query(sql);
      }
      continue;
    }
    if (name.includes("146")) {
      if (!(await tableExists("marketplace", "saved_product_lists"))) {
        await testDb.query(sql);
      }
      continue;
    }
    if (name.includes("145")) {
      if (!(await tableExists("marketplace", "product_reviews"))) {
        await testDb.query(sql);
      }
      continue;
    }
    if (name.includes("139")) {
      if (!(await tableExists("marketplace", "orders"))) await testDb.query(sql);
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

async function createSupplierTenant(label: string): Promise<string> {
  const rows = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (name, schema, domain, tenant_type, is_active)
     VALUES ($1, $2, $3, 'supplier', true)
     RETURNING id::text AS id`,
    [
      `Analytics Supplier ${label}`,
      `sup_analytics_${label}_${Date.now()}`,
      `analytics-${label}-${Date.now()}.internal`,
    ],
  );
  return rows[0].id;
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

async function createBuyer(): Promise<{ userId: string; profileId: string }> {
  const email = `analytics-buyer-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword("Analytics!@#456");

  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, 'Buyer', 'patient', r.id, true, true
     FROM public.roles r WHERE r.name = 'patient' LIMIT 1
     RETURNING id::text AS id`,
    [email, hash],
  );
  const userId = users[0].id;

  const profiles = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.customer_profiles (user_id, profile_origin, display_name)
     VALUES ($1::uuid, 'public_signup', 'Buyer')
     RETURNING id::text AS id`,
    [userId],
  );

  return { userId, profileId: profiles[0].id };
}

async function countEvents(
  sellerTenantId: string,
  eventType: string,
): Promise<number> {
  const rows = await testDb.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM marketplace.supplier_analytics_events
     WHERE seller_tenant_id = $1::uuid AND event_type = $2`,
    [sellerTenantId, eventType],
  );
  return rows[0].n;
}

analyticsTest("Marketplace supplier analytics - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  _resetMarketplaceSupplierAnalyticsServiceForTests();
});

analyticsTest("supplier sees only own analytics summary", async () => {
  const supplierA = await createSupplierTenant("A");
  const supplierB = await createSupplierTenant("B");
  const now = new Date();

  await analyticsService.recordEvent({
    sellerTenantId: supplierA,
    eventType: "listing_viewed",
    listingId: crypto.randomUUID(),
  });
  await analyticsService.recordEvent({
    sellerTenantId: supplierB,
    eventType: "order_paid",
    amount: 5000,
    currency: "EUR",
  });

  const summaryA = await analyticsService.getSummary(supplierActor(supplierA), {
    from: new Date(now.getTime() - 86400000).toISOString(),
    to: new Date(now.getTime() + 86400000).toISOString(),
  });
  const summaryB = await analyticsService.getSummary(supplierActor(supplierB), {
    from: new Date(now.getTime() - 86400000).toISOString(),
    to: new Date(now.getTime() + 86400000).toISOString(),
  });

  assertEquals(summaryA.totalViews, 1);
  assertEquals(summaryA.totalOrders, 0);
  assertEquals(summaryB.totalOrders, 1);
  assertEquals(summaryB.grossRevenue, 5000);
  assertEquals(summaryB.totalViews, 0);
});

analyticsTest("pharmacy workspace cannot read supplier analytics", async () => {
  const pharmacyTenant = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (name, schema, domain, tenant_type, is_active)
     VALUES ('Pharmacy Analytics', 'ph_an', 'ph-an.internal', 'pharmacy', true)
     RETURNING id::text AS id`,
  );
  const pharmacyActor: MarketplaceSellerActor = {
    userId: crypto.randomUUID(),
    tenantId: pharmacyTenant[0].id,
    membershipId: crypto.randomUUID(),
    tenantType: "pharmacy",
    role: "pharmacist",
  };

  let threw = false;
  try {
    await analyticsService.getSummary(pharmacyActor, {});
  } catch (err) {
    threw = true;
    assertEquals((err as { code: string }).code, "SUPPLIER_WORKSPACE_REQUIRED");
  }
  assert(threw);
});

analyticsTest("events recorded for cart add on supplier listing", async () => {
  const tables = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_name = 'supplier_marketplace_listings'
     ) AS ok`,
  );
  if (!tables[0]?.ok) return;

  const fixture = await simulateSupplierStockPayload(testDb, {
    availableQuantity: 10,
    availabilityStatus: "available",
  });
  if ("payloadRejected" in fixture && fixture.payloadRejected) return;

  const buyer = await createBuyer();
  await cartService.addItem(buyer.userId, fixture.listingId, 1);

  const n = await countEvents(fixture.supplierTenantId, "added_to_cart");
  assertEquals(n, 1);

  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [buyer.userId]);
});

analyticsTest("events recorded for saved product on supplier listing", async () => {
  const tables = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_name = 'supplier_marketplace_listings'
     ) AS ok`,
  );
  if (!tables[0]?.ok) return;

  const fixture = await simulateSupplierStockPayload(testDb, {
    availableQuantity: 10,
    availabilityStatus: "available",
  });
  if ("payloadRejected" in fixture && fixture.payloadRejected) return;

  const buyer = await createBuyer();
  await savedService.saveListing(buyer.userId, fixture.listingId);

  const n = await countEvents(fixture.supplierTenantId, "product_saved");
  assertEquals(n, 1);

  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [buyer.userId]);
});

analyticsTest("summary aggregates multiple event types", async () => {
  const supplierId = await createSupplierTenant("agg");
  const listingId = crypto.randomUUID();
  const now = new Date();

  await analyticsService.recordEvent({
    sellerTenantId: supplierId,
    listingId,
    eventType: "listing_viewed",
  });
  await analyticsService.recordEvent({
    sellerTenantId: supplierId,
    listingId,
    eventType: "product_saved",
  });
  await analyticsService.recordEvent({
    sellerTenantId: supplierId,
    listingId,
    eventType: "added_to_cart",
  });
  await analyticsService.recordEvent({
    sellerTenantId: supplierId,
    listingId,
    eventType: "order_paid",
    amount: 2500,
    currency: "EUR",
  });
  await analyticsService.recordEvent({
    sellerTenantId: supplierId,
    listingId,
    eventType: "return_requested",
  });

  const summary = await analyticsService.getSummary(supplierActor(supplierId), {
    from: new Date(now.getTime() - 86400000).toISOString(),
    to: new Date(now.getTime() + 86400000).toISOString(),
  });

  assertEquals(summary.totalViews, 1);
  assertEquals(summary.totalSaved, 1);
  assertEquals(summary.totalCartAdds, 1);
  assertEquals(summary.totalOrders, 1);
  assertEquals(summary.grossRevenue, 2500);
  assertEquals(summary.returnRate, 1);
  assertEquals(summary.topProducts.length, 1);
  assertEquals(summary.topProducts[0].listingId, listingId);
});

analyticsTest("product analytics and date filters work", async () => {
  const supplierId = await createSupplierTenant("dates");
  const listingId = crypto.randomUUID();
  const old = new Date("2020-01-01T00:00:00.000Z");
  const recent = new Date();

  await testDb.execute(
    `INSERT INTO marketplace.supplier_analytics_events (
       seller_tenant_id, listing_id, event_type, created_at
     ) VALUES ($1::uuid, $2::uuid, 'listing_viewed', $3::timestamptz)`,
    [supplierId, listingId, old.toISOString()],
  );
  await analyticsService.recordEvent({
    sellerTenantId: supplierId,
    listingId,
    eventType: "order_paid",
    amount: 1000,
  });

  const summary = await analyticsService.getSummary(supplierActor(supplierId), {
    from: new Date(recent.getTime() - 3600000).toISOString(),
    to: new Date(recent.getTime() + 3600000).toISOString(),
  });
  assertEquals(summary.totalViews, 0);
  assertEquals(summary.totalOrders, 1);

  const products = await analyticsService.getProducts(supplierActor(supplierId), {
    from: new Date(recent.getTime() - 3600000).toISOString(),
    to: new Date(recent.getTime() + 3600000).toISOString(),
  });
  assertEquals(products.products.length, 1);
  assertEquals(products.products[0].orders, 1);

  const ts = await analyticsService.getTimeseries(supplierActor(supplierId), {
    from: new Date(recent.getTime() - 86400000).toISOString(),
    to: new Date(recent.getTime() + 86400000).toISOString(),
    period: "day",
  });
  assert(ts.points.length >= 1);
});

analyticsTest("analytics responses expose no buyer or clinical data", async () => {
  const supplierId = await createSupplierTenant("privacy");
  await analyticsService.recordEvent({
    sellerTenantId: supplierId,
    eventType: "order_paid",
    customerProfileId: crypto.randomUUID(),
    metadata: { note: "test" },
    amount: 100,
  });

  const summary = await analyticsService.getSummary(supplierActor(supplierId), {});
  const json = JSON.stringify(summary);
  assert(!json.includes("customer_profile"));
  assert(!json.includes("buyer"));
  assert(!json.includes("email"));
  assert(!json.includes("prescription"));
  assert(!json.includes("patient"));
});
