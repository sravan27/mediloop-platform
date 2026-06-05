/**
 * PR-16 — Marketplace buy again / reorder tests.
 */

import {
  assert,
  assertEquals,
  assertExists,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { simulateSupplierStockPayload } from "../../utils/supplierStockScenarioHelpers.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import {
  MarketplaceBuyAgainError,
  MarketplaceBuyAgainService,
  _resetMarketplaceBuyAgainServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplaceBuyAgainService.ts";
import { MarketplaceCartService } from "../../../backend/modules/marketplace/services/marketplaceCartService.ts";
import { TestDb } from "../../utils/testDb.ts";

const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_138_marketplace_carts.sql",
  "migration_139_marketplace_orders.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();
const buyAgainService = new MarketplaceBuyAgainService();
const cartService = new MarketplaceCartService();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const buyAgainTest = (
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

async function createBuyer(): Promise<{ userId: string; profileId: string }> {
  const email = `buyagain-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword("BuyAgain!@#456");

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

async function seedListing(price = 12.5): Promise<{ listingId: string; tenantId: string }> {
  const tenantRows = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (name, schema, domain, tenant_type, is_active)
     VALUES ($1, $2, $3, 'pharmacy', true)
     RETURNING id::text AS id`,
    [
      `BuyAgain Pharmacy ${Date.now()}`,
      `ph_ba_${Date.now()}`,
      `buyagain-${Date.now()}.internal`,
    ],
  );
  const tenantId = tenantRows[0].id;

  const stockRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_stock_items (
       pharmacy_tenant_id, medication_code, medication_code_system, medication_name,
       quantity_available, availability_status, sale_price
     ) VALUES ($1::uuid, 'BA-001', 'internal', 'Buy Again Product', 50, 'in_stock', $2)
     RETURNING id::text AS id`,
    [tenantId, price],
  );

  const listingRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_marketplace_listings (
       pharmacy_tenant_id, stock_item_id, regulatory_type, public_title, public_price,
       currency, status, visibility, compliance_status, is_publicly_visible, published_at
     ) VALUES ($1::uuid, $2::uuid, 'parapharmacy', 'Buy Again Listing', $3, 'EUR',
       'published', 'public', 'eligible', true, now())
     RETURNING id::text AS id`,
    [tenantId, stockRows[0].id, price],
  );

  return { listingId: listingRows[0].id, tenantId };
}

async function seedPaidOrder(
  userId: string,
  profileId: string,
  listingId: string,
  tenantId: string,
  opts: {
    quantity?: number;
    unitPriceCents?: number;
    metadata?: Record<string, unknown>;
    status?: string;
  } = {},
): Promise<string> {
  const quantity = opts.quantity ?? 2;
  const unitCents = opts.unitPriceCents ?? 1250;
  const status = opts.status ?? "paid";
  const metadata = JSON.stringify({
    publicTitle: "Buy Again Listing",
    regulatoryType: "otc",
    isMarketplaceEligible: true,
    ...opts.metadata,
  });

  const orderRows = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.orders (
       customer_profile_id, buyer_user_id, status, currency,
       subtotal_amount, total_amount, payment_status, paid_at
     ) VALUES ($1::uuid, $2::uuid, $3, 'EUR', $4, $4,
       CASE WHEN $3 = 'paid' THEN 'paid' ELSE 'pending' END,
       CASE WHEN $3 = 'paid' THEN now() ELSE NULL END)
     RETURNING id::text AS id`,
    [profileId, userId, status, unitCents * quantity],
  );
  const orderId = orderRows[0].id;

  const lineTotal = unitCents * quantity;
  await testDb.query(
    `INSERT INTO marketplace.order_items (
       order_id, listing_id, seller_tenant_id, quantity,
       unit_price_amount, line_total_amount, currency, metadata
     ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, 'EUR', $7::jsonb)`,
    [orderId, listingId, tenantId, quantity, unitCents, lineTotal, metadata],
  );

  return orderId;
}

async function cleanupBuyer(userId: string): Promise<void> {
  await testDb.execute(
    `DELETE FROM marketplace.cart_items
     WHERE cart_id IN (
       SELECT id FROM marketplace.carts WHERE customer_profile_id IN (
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
  await testDb.execute(`DELETE FROM marketplace.order_items WHERE order_id IN (
    SELECT id FROM marketplace.orders WHERE buyer_user_id = $1::uuid
  )`, [userId]);
  await testDb.execute(`DELETE FROM marketplace.orders WHERE buyer_user_id = $1::uuid`, [
    userId,
  ]);
  await testDb.execute(
    `DELETE FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
    [userId],
  );
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
}

buyAgainTest("Marketplace buy again - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  _resetMarketplaceBuyAgainServiceForTests();
});

buyAgainTest("buyer can buy again from own paid order", async () => {
  const buyer = await createBuyer();
  const { listingId, tenantId } = await seedListing();
  const orderId = await seedPaidOrder(buyer.userId, buyer.profileId, listingId, tenantId);

  const result = await buyAgainService.buyAgain(buyer.userId, orderId);
  assertEquals(result.addedItems.length, 1);
  assertEquals(result.addedItems[0].listingId, listingId);
  assertEquals(result.addedItems[0].quantity, 2);
  assert(result.cart.items.length >= 1);

  await cleanupBuyer(buyer.userId);
});

buyAgainTest("buyer cannot buy again from another buyer order", async () => {
  const a = await createBuyer();
  const b = await createBuyer();
  const { listingId, tenantId } = await seedListing();
  const orderId = await seedPaidOrder(a.userId, a.profileId, listingId, tenantId);

  await assertRejects(
    () => buyAgainService.buyAgain(b.userId, orderId),
    MarketplaceBuyAgainError,
    "not found",
  );

  await cleanupBuyer(a.userId);
  await cleanupBuyer(b.userId);
});

buyAgainTest("buy again merges with existing cart line", async () => {
  const buyer = await createBuyer();
  const { listingId, tenantId } = await seedListing();
  const orderId = await seedPaidOrder(buyer.userId, buyer.profileId, listingId, tenantId, {
    quantity: 2,
  });

  await cartService.addItem(buyer.userId, listingId, 1);
  const result = await buyAgainService.buyAgain(buyer.userId, orderId);
  const line = result.cart.items.find((i) => i.listingId === listingId);
  assertEquals(line?.quantity, 3);

  await cleanupBuyer(buyer.userId);
});

buyAgainTest("buy again returns PRICE_CHANGED when listing price differs", async () => {
  const buyer = await createBuyer();
  const { listingId, tenantId } = await seedListing(15.0);
  const orderId = await seedPaidOrder(buyer.userId, buyer.profileId, listingId, tenantId, {
    unitPriceCents: 1250,
  });

  await testDb.execute(
    `UPDATE pharmacy_marketplace_listings SET public_price = 18.50 WHERE id = $1::uuid`,
    [listingId],
  );

  const result = await buyAgainService.buyAgain(buyer.userId, orderId);
  const priceWarn = result.warnings.find((w) => w.code === "PRICE_CHANGED");
  assertExists(priceWarn);
  assertEquals(priceWarn?.oldUnitPriceAmount, 1250);
  assertEquals(priceWarn?.newUnitPriceAmount, 1850);

  await cleanupBuyer(buyer.userId);
});

buyAgainTest("buy again skips missing listing", async () => {
  const buyer = await createBuyer();
  const { listingId, tenantId } = await seedListing();
  const orderId = await seedPaidOrder(buyer.userId, buyer.profileId, listingId, tenantId);
  await testDb.execute(
    `UPDATE marketplace.order_items SET listing_id = $2::uuid WHERE order_id = $1::uuid`,
    [orderId, crypto.randomUUID()],
  );

  const result = await buyAgainService.buyAgain(buyer.userId, orderId);
  assertEquals(result.addedItems.length, 0);
  assert(result.warnings.some((w) => w.code === "LISTING_NOT_FOUND"));

  await cleanupBuyer(buyer.userId);
});

buyAgainTest("buy again blocks prescription-like item", async () => {
  const buyer = await createBuyer();
  const { listingId, tenantId } = await seedListing();
  const orderId = await seedPaidOrder(buyer.userId, buyer.profileId, listingId, tenantId, {
    metadata: { regulatoryType: "prescription_required", isPrescription: true },
  });

  const result = await buyAgainService.buyAgain(buyer.userId, orderId);
  assertEquals(result.addedItems.length, 0);
  assert(result.warnings.some((w) => w.code === "ITEM_NOT_REORDERABLE"));

  await cleanupBuyer(buyer.userId);
});

buyAgainTest("buy again does not create a new order", async () => {
  const buyer = await createBuyer();
  const { listingId, tenantId } = await seedListing();
  const orderId = await seedPaidOrder(buyer.userId, buyer.profileId, listingId, tenantId);

  const before = await testDb.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM marketplace.orders WHERE buyer_user_id = $1::uuid`,
    [buyer.userId],
  );

  await buyAgainService.buyAgain(buyer.userId, orderId);

  const after = await testDb.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM marketplace.orders WHERE buyer_user_id = $1::uuid`,
    [buyer.userId],
  );

  assertEquals(before[0].n, after[0].n);

  await cleanupBuyer(buyer.userId);
});

buyAgainTest("buy again response hides private seller data", async () => {
  const buyer = await createBuyer();
  const { listingId, tenantId } = await seedListing();
  const orderId = await seedPaidOrder(buyer.userId, buyer.profileId, listingId, tenantId);

  const result = await buyAgainService.buyAgain(buyer.userId, orderId);
  const json = JSON.stringify(result);
  assert(!json.includes("seller_tenant"));
  assert(!json.includes("prescription"));

  await cleanupBuyer(buyer.userId);
});

buyAgainTest("buy again rejects unpaid order", async () => {
  const buyer = await createBuyer();
  const { listingId, tenantId } = await seedListing();
  const orderId = await seedPaidOrder(buyer.userId, buyer.profileId, listingId, tenantId, {
    status: "awaiting_payment",
  });

  await assertRejects(
    () => buyAgainService.buyAgain(buyer.userId, orderId),
    MarketplaceBuyAgainError,
    "paid",
  );

  await cleanupBuyer(buyer.userId);
});

buyAgainTest("buy again uses current server price in cart", async () => {
  const buyer = await createBuyer();
  const { listingId, tenantId } = await seedListing(10.0);
  const orderId = await seedPaidOrder(buyer.userId, buyer.profileId, listingId, tenantId, {
    unitPriceCents: 1000,
  });

  await testDb.execute(
    `UPDATE pharmacy_marketplace_listings SET public_price = 14.25 WHERE id = $1::uuid`,
    [listingId],
  );

  const result = await buyAgainService.buyAgain(buyer.userId, orderId);
  const line = result.cart.items.find((i) => i.listingId === listingId);
  assertExists(line);
  assertEquals(line.unitPriceAmount, 1425);

  await cleanupBuyer(buyer.userId);
});

buyAgainTest("buy again returns updated cart", async () => {
  const buyer = await createBuyer();
  const { listingId, tenantId } = await seedListing();
  const orderId = await seedPaidOrder(buyer.userId, buyer.profileId, listingId, tenantId);

  const result = await buyAgainService.buyAgain(buyer.userId, orderId);
  assertExists(result.cart.id);
  assert(Array.isArray(result.cart.items));

  await cleanupBuyer(buyer.userId);
});

buyAgainTest("buy again caps quantity when supplier stock is lower", async () => {
  const tables = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_name = 'supplier_marketplace_listings'
     ) AS ok`,
  );
  if (!tables[0]?.ok) return;

  const buyer = await createBuyer();
  const fixture = await simulateSupplierStockPayload(testDb, {
    availableQuantity: 2,
    availabilityStatus: "available",
  });
  if ("payloadRejected" in fixture && fixture.payloadRejected) return;

  const orderId = await seedPaidOrder(
    buyer.userId,
    buyer.profileId,
    fixture.listingId,
    fixture.supplierTenantId,
    { quantity: 5, unitPriceCents: 500 },
  );

  const result = await buyAgainService.buyAgain(buyer.userId, orderId);
  assertEquals(result.addedItems[0]?.quantity, 2);
  assert(result.warnings.some((w) => w.code === "QUANTITY_CAPPED"));

  await cleanupBuyer(buyer.userId);
});

buyAgainTest("buy again skips supplier listing with zero stock", async () => {
  const tables = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_name = 'supplier_marketplace_listings'
     ) AS ok`,
  );
  if (!tables[0]?.ok) return;

  const buyer = await createBuyer();
  const fixture = await simulateSupplierStockPayload(testDb, {
    availableQuantity: 3,
    availabilityStatus: "available",
  });
  if ("payloadRejected" in fixture && fixture.payloadRejected) return;

  const orderId = await seedPaidOrder(
    buyer.userId,
    buyer.profileId,
    fixture.listingId,
    fixture.supplierTenantId,
    { quantity: 1 },
  );

  await simulateSupplierStockPayload(
    testDb,
    { availableQuantity: 0, availabilityStatus: "available" },
    {
      catalogId: fixture.catalogId,
      listingId: fixture.listingId,
      supplierTenantId: fixture.supplierTenantId,
    },
  );

  const result = await buyAgainService.buyAgain(buyer.userId, orderId);
  assertEquals(result.addedItems.length, 0);
  assert(
    result.warnings.some((w) =>
      w.code === "LISTING_NOT_FOUND" || w.code === "LISTING_UNAVAILABLE"
    ),
  );

  await cleanupBuyer(buyer.userId);
});
