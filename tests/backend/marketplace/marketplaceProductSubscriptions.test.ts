/**
 * PR-19 — Marketplace product subscriptions / auto-replenishment.
 */

import {
  assert,
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import {
  computeNextRunAt,
  MarketplaceProductSubscriptionError,
  MarketplaceProductSubscriptionService,
  _resetMarketplaceProductSubscriptionServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplaceProductSubscriptionService.ts";
import { simulateSupplierStockPayload } from "../../utils/supplierStockScenarioHelpers.ts";
import { TestDb } from "../../utils/testDb.ts";

const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_138_marketplace_carts.sql",
  "migration_149_marketplace_product_subscriptions.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();
const subscriptionService = new MarketplaceProductSubscriptionService();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const subscriptionTest = (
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
    if (name.includes("149")) {
      if (!(await tableExists("marketplace", "product_subscriptions"))) {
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
        `SELECT EXISTS (
           SELECT 1 FROM public.roles WHERE name = 'marketplace_customer'
         ) AS ok`,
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

async function createBuyer(): Promise<{ userId: string; profileId: string }> {
  const email = `sub-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword("SubTest!@#456");

  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, 'Sub Shopper', 'patient', r.id, true, true
     FROM public.roles r WHERE r.name = 'patient' LIMIT 1
     RETURNING id::text AS id`,
    [email, hash],
  );
  const userId = users[0].id;

  const profiles = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.customer_profiles (user_id, profile_origin, display_name)
     VALUES ($1::uuid, 'public_signup', 'Sub Shopper')
     RETURNING id::text AS id`,
    [userId],
  );

  return { userId, profileId: profiles[0].id };
}

async function seedEligibleListing(price = 12.5): Promise<string> {
  const tenantRows = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (name, schema, domain, tenant_type, is_active)
     VALUES ($1, $2, $3, 'pharmacy', true)
     RETURNING id::text AS id`,
    [
      `Sub Test Pharmacy ${Date.now()}`,
      `pharm_sub_${Date.now()}`,
      `sub-test-${Date.now()}.internal`,
    ],
  );
  const tenantId = tenantRows[0].id;

  const stockRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_stock_items (
       pharmacy_tenant_id, medication_code, medication_code_system, medication_name,
       quantity_available, availability_status, sale_price
     ) VALUES ($1::uuid, 'SUB-001', 'internal', 'Sub Test Product', 10, 'in_stock', $2)
     RETURNING id::text AS id`,
    [tenantId, price],
  );

  const listingRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_marketplace_listings (
       pharmacy_tenant_id, stock_item_id, regulatory_type, public_title, public_price,
       currency, status, visibility, compliance_status, is_publicly_visible, published_at
     ) VALUES ($1::uuid, $2::uuid, 'parapharmacy', 'Sub Test Listing', $3, 'EUR',
       'published', 'public', 'eligible', true, now())
     RETURNING id::text AS id`,
    [tenantId, stockRows[0].id, price],
  );

  return listingRows[0].id;
}

async function seedBlockedRxListing(): Promise<string> {
  const tenantRows = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (name, schema, domain, tenant_type, is_active)
     VALUES ($1, $2, $3, 'pharmacy', true)
     RETURNING id::text AS id`,
    [
      `Rx Block Pharmacy ${Date.now()}`,
      `pharm_rx_${Date.now()}`,
      `rx-block-${Date.now()}.internal`,
    ],
  );
  const tenantId = tenantRows[0].id;

  const stockRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_stock_items (
       pharmacy_tenant_id, medication_code, medication_code_system, medication_name,
       quantity_available, availability_status, sale_price, prescription_required
     ) VALUES ($1::uuid, 'RX-001', 'internal', 'Rx Product', 10, 'in_stock', 20.00, true)
     RETURNING id::text AS id`,
    [tenantId],
  );

  const listingRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_marketplace_listings (
       pharmacy_tenant_id, stock_item_id, regulatory_type, public_title, public_price,
       currency, status, visibility, compliance_status, is_publicly_visible, published_at
     ) VALUES ($1::uuid, $2::uuid, 'prescription_required', 'Rx Listing', 20.00, 'EUR',
       'published', 'public', 'blocked_rx', false, now())
     RETURNING id::text AS id`,
    [tenantId, stockRows[0].id],
  );

  return listingRows[0].id;
}

async function cleanupBuyer(userId: string): Promise<void> {
  await testDb.execute(
    `DELETE FROM marketplace.product_subscription_runs
     WHERE subscription_id IN (
       SELECT id FROM marketplace.product_subscriptions
       WHERE buyer_user_id = $1::uuid
     )`,
    [userId],
  );
  await testDb.execute(
    `DELETE FROM marketplace.product_subscription_items
     WHERE subscription_id IN (
       SELECT id FROM marketplace.product_subscriptions
       WHERE buyer_user_id = $1::uuid
     )`,
    [userId],
  );
  await testDb.execute(
    `DELETE FROM marketplace.product_subscriptions WHERE buyer_user_id = $1::uuid`,
    [userId],
  );
  await testDb.execute(
    `DELETE FROM marketplace.cart_items
     WHERE cart_id IN (
       SELECT id FROM marketplace.carts
       WHERE customer_profile_id IN (
         SELECT id FROM marketplace.customer_profiles WHERE user_id = $1::uuid
       )
     )`,
    [userId],
  );
  await testDb.execute(
    `DELETE FROM marketplace.carts
     WHERE customer_profile_id IN (
       SELECT id FROM marketplace.customer_profiles WHERE user_id = $1::uuid
     )`,
    [userId],
  );
  await testDb.execute(
    `DELETE FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
    [userId],
  );
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
}

subscriptionTest("setup migrations", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  _resetMarketplaceProductSubscriptionServiceForTests();
});

subscriptionTest("computeNextRunAt advances monthly interval", () => {
  const from = new Date("2026-01-15T12:00:00.000Z");
  const next = computeNextRunAt(from, "monthly", 1);
  assertEquals(next.toISOString(), "2026-02-15T12:00:00.000Z");
});

subscriptionTest("create subscription for eligible listing", async () => {
  const { userId } = await createBuyer();
  const listingId = await seedEligibleListing();

  const created = await subscriptionService.createSubscription(userId, {
    items: [{ listingId, quantity: 2 }],
    frequency: "monthly",
    intervalCount: 1,
  });

  assertEquals(created.status, "active");
  assertEquals(created.paymentMode, "manual_checkout");
  assertEquals(created.items.length, 1);
  assertEquals(created.items[0]?.listingId, listingId);
  assertEquals(created.items[0]?.quantity, 2);
  assert(created.nextRunAt);

  await cleanupBuyer(userId);
});

subscriptionTest("block prescription-like listing on create", async () => {
  const { userId } = await createBuyer();
  const listingId = await seedBlockedRxListing();

  await assertRejects(
    () =>
      subscriptionService.createSubscription(userId, {
        items: [{ listingId, quantity: 1 }],
        frequency: "monthly",
      }),
    MarketplaceProductSubscriptionError,
    undefined,
  );

  await cleanupBuyer(userId);
});

subscriptionTest("customer cannot access another customer subscription", async () => {
  const buyerA = await createBuyer();
  const buyerB = await createBuyer();
  const listingId = await seedEligibleListing();

  const created = await subscriptionService.createSubscription(buyerA.userId, {
    items: [{ listingId, quantity: 1 }],
    frequency: "weekly",
  });

  await assertRejects(
    () => subscriptionService.getSubscription(buyerB.userId, created.id),
    MarketplaceProductSubscriptionError,
    undefined,
  );

  await cleanupBuyer(buyerA.userId);
  await cleanupBuyer(buyerB.userId);
});

subscriptionTest("pause subscription", async () => {
  const { userId } = await createBuyer();
  const listingId = await seedEligibleListing();
  const created = await subscriptionService.createSubscription(userId, {
    items: [{ listingId, quantity: 1 }],
    frequency: "monthly",
  });

  const paused = await subscriptionService.pauseSubscription(userId, created.id);
  assertEquals(paused.status, "paused");
  assert(paused.pausedAt);

  await cleanupBuyer(userId);
});

subscriptionTest("resume subscription", async () => {
  const { userId } = await createBuyer();
  const listingId = await seedEligibleListing();
  const created = await subscriptionService.createSubscription(userId, {
    items: [{ listingId, quantity: 1 }],
    frequency: "monthly",
  });
  await subscriptionService.pauseSubscription(userId, created.id);

  const resumed = await subscriptionService.resumeSubscription(userId, created.id);
  assertEquals(resumed.status, "active");
  assertEquals(resumed.pausedAt, null);

  await cleanupBuyer(userId);
});

subscriptionTest("cancel subscription", async () => {
  const { userId } = await createBuyer();
  const listingId = await seedEligibleListing();
  const created = await subscriptionService.createSubscription(userId, {
    items: [{ listingId, quantity: 1 }],
    frequency: "monthly",
  });

  const cancelled = await subscriptionService.cancelSubscription(userId, created.id);
  assertEquals(cancelled.status, "cancelled");
  assert(cancelled.cancelledAt);

  await cleanupBuyer(userId);
});

subscriptionTest("run-now adds valid item to cart", async () => {
  const { userId, profileId } = await createBuyer();
  const listingId = await seedEligibleListing();

  const created = await subscriptionService.createSubscription(userId, {
    items: [{ listingId, quantity: 2 }],
    frequency: "monthly",
  });

  const result = await subscriptionService.runSubscriptionNow(userId, created.id);
  assertEquals(result.run.status, "cart_created");
  assertEquals(result.run.orderId, null);
  assert(result.cart?.id);
  assert(result.cart.itemCount >= 2);

  const cartRows = await testDb.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM marketplace.cart_items ci
     JOIN marketplace.carts c ON c.id = ci.cart_id
     WHERE c.customer_profile_id = $1::uuid AND ci.listing_id = $2::uuid`,
    [profileId, listingId],
  );
  assertEquals(Number(cartRows[0]?.count ?? 0), 1);

  await cleanupBuyer(userId);
});

subscriptionTest("run-now uses current price and records PRICE_CHANGED warning", async () => {
  const { userId } = await createBuyer();
  const listingId = await seedEligibleListing(10);

  const created = await subscriptionService.createSubscription(userId, {
    items: [{ listingId, quantity: 1 }],
    frequency: "monthly",
  });

  await testDb.execute(
    `UPDATE pharmacy_marketplace_listings SET public_price = 15.00 WHERE id = $1::uuid`,
    [listingId],
  );

  const result = await subscriptionService.runSubscriptionNow(userId, created.id);
  assert(result.run.warnings.some((w) => w.code === "PRICE_CHANGED"));

  const itemRows = await testDb.query<{ unit_price_amount: number }>(
    `SELECT unit_price_amount FROM marketplace.cart_items WHERE listing_id = $1::uuid`,
    [listingId],
  );
  assertEquals(itemRows[0]?.unit_price_amount, 1500);

  await cleanupBuyer(userId);
});

subscriptionTest("run-now caps quantity when supplier stock lower", async () => {
  const tables = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_name = 'supplier_marketplace_listings'
     ) AS ok`,
  );
  if (!tables[0]?.ok) return;

  const { userId } = await createBuyer();
  const fixture = await simulateSupplierStockPayload(testDb, {
    availableQuantity: 2,
    availabilityStatus: "available",
  });
  if ("payloadRejected" in fixture && fixture.payloadRejected) return;

  const created = await subscriptionService.createSubscription(userId, {
    items: [{ listingId: fixture.listingId, quantity: 5 }],
    frequency: "monthly",
  });

  const result = await subscriptionService.runSubscriptionNow(userId, created.id);
  assert(result.run.warnings.some((w) => w.code === "QUANTITY_CAPPED"));

  const qtyRows = await testDb.query<{ quantity: number }>(
    `SELECT quantity FROM marketplace.cart_items WHERE listing_id = $1::uuid`,
    [fixture.listingId],
  );
  assertEquals(qtyRows[0]?.quantity, 2);

  await cleanupBuyer(userId);
});

subscriptionTest("run-now skips unavailable listing", async () => {
  const { userId } = await createBuyer();
  const listingId = await seedEligibleListing();
  const created = await subscriptionService.createSubscription(userId, {
    items: [{ listingId, quantity: 1 }],
    frequency: "monthly",
  });

  await testDb.execute(
    `UPDATE pharmacy_marketplace_listings
     SET status = 'archived', is_publicly_visible = false
     WHERE id = $1::uuid`,
    [listingId],
  );

  const result = await subscriptionService.runSubscriptionNow(userId, created.id);
  assertEquals(result.run.status, "skipped");
  assert(result.run.warnings.some((w) => w.code === "LISTING_UNAVAILABLE"));

  await cleanupBuyer(userId);
});

subscriptionTest("next_run_at advances after run", async () => {
  const { userId } = await createBuyer();
  const listingId = await seedEligibleListing();
  const created = await subscriptionService.createSubscription(userId, {
    items: [{ listingId, quantity: 1 }],
    frequency: "monthly",
  });
  const before = created.nextRunAt;

  const result = await subscriptionService.runSubscriptionNow(userId, created.id);
  assert(result.subscription.nextRunAt > before);

  await cleanupBuyer(userId);
});

subscriptionTest("run does not create order or payment", async () => {
  const { userId, profileId } = await createBuyer();
  const listingId = await seedEligibleListing();
  const created = await subscriptionService.createSubscription(userId, {
    items: [{ listingId, quantity: 1 }],
    frequency: "monthly",
  });

  await subscriptionService.runSubscriptionNow(userId, created.id);

  const orders = await testDb.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM marketplace.orders
     WHERE customer_profile_id = $1::uuid`,
    [profileId],
  );
  assertEquals(Number(orders[0]?.count ?? 0), 0);

  await cleanupBuyer(userId);
});

subscriptionTest("subscription response exposes no clinical or supplier-private fields", async () => {
  const { userId } = await createBuyer();
  const listingId = await seedEligibleListing();
  const created = await subscriptionService.createSubscription(userId, {
    items: [{ listingId, quantity: 1 }],
    frequency: "monthly",
  });

  const json = JSON.stringify(created);
  assert(!json.includes("prescription"));
  assert(!json.includes("tenant"));
  assert(!json.includes("clinical"));

  await cleanupBuyer(userId);
});
