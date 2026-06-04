/**
 * PR-7 — Marketplace checkout + order ownership
 */
import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { TestDb } from "../../utils/testDb.ts";
import { TestServer } from "../../utils/testServer.ts";
import {
  applySupplierStockPayloadToCatalog,
  simulateSupplierStockPayload,
} from "../../utils/supplierStockScenarioHelpers.ts";

const PORT = 8022;
const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_137_oauth_authorization_codes.sql",
  "migration_138_marketplace_carts.sql",
  "migration_139_marketplace_orders.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testServer = new TestServer(PORT);
const testDb = new TestDb();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const checkoutTest = (
  name: string,
  fn: (t: Deno.TestContext) => void | Promise<void>,
) =>
  Deno.test({
    name,
    ignore: !hasDatabaseUrl,
    sanitizeResources: false,
    sanitizeOps: false,
  }, fn);

async function applyMigrationsIfNeeded(): Promise<void> {
  for (const path of MIGRATIONS) {
    const name = path.split(/[/\\]/).pop() ?? path;
    if (name.includes("139")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = 'marketplace' AND table_name = 'orders'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(await Deno.readTextFile(path));
      continue;
    }
    if (name.includes("138")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = 'marketplace' AND table_name = 'carts'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(await Deno.readTextFile(path));
      continue;
    }
    if (name.includes("137")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = 'auth' AND table_name = 'oauth_authorization_codes'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(await Deno.readTextFile(path));
      continue;
    }
    if (name.includes("136")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM public.roles WHERE name = 'marketplace_customer'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(await Deno.readTextFile(path));
      continue;
    }
    if (name.includes("135")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = 'marketplace' AND table_name = 'customer_profiles'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(await Deno.readTextFile(path));
    }
  }
}

async function seedPublicListing(opts: {
  price?: number;
  quantityAvailable?: number;
} = {}): Promise<{ listingId: string; tenantId: string; stockItemId: string }> {
  const price = opts.price ?? 19.99;
  const qty = opts.quantityAvailable ?? 50;

  const tenantRows = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (id, name, schema, domain, tenant_type, is_active)
     VALUES (gen_random_uuid(), $1, $2, $3, 'pharmacy', true)
     RETURNING id::text AS id`,
    [
      `Checkout Test Pharmacy ${Date.now()}`,
      `pharmacy_checkout_${Date.now()}`,
      `checkout-test-${Date.now()}.internal`,
    ],
  );
  const tenantId = tenantRows[0].id;

  const stockRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_stock_items (
       pharmacy_tenant_id, medication_code, medication_code_system, medication_name,
       quantity_available, availability_status, sale_price
     ) VALUES ($1::uuid, 'CHECKOUT-TEST-001', 'internal', 'Checkout Test Product', $2, 'in_stock', $3)
     RETURNING id::text AS id`,
    [tenantId, qty, price],
  );
  const stockItemId = stockRows[0].id;

  const listingRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_marketplace_listings (
       pharmacy_tenant_id, stock_item_id, regulatory_type, public_title, public_price,
       currency, status, visibility, compliance_status, is_publicly_visible, published_at
     ) VALUES ($1::uuid, $2::uuid, 'parapharmacy', 'Checkout Test Listing', $3, 'EUR',
       'published', 'public', 'eligible', true, now())
     RETURNING id::text AS id`,
    [tenantId, stockItemId, price],
  );

  return {
    listingId: listingRows[0].id,
    tenantId,
    stockItemId,
  };
}

async function createMarketplaceUserToken(): Promise<{
  userId: string;
  token: string;
}> {
  const email = `checkout-user-${Date.now()}@example.com`;
  const password = "CheckoutTest!@#456";
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword(password);

  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, 'Checkout Shopper', 'patient', r.id, true, true
     FROM public.roles r WHERE r.name = 'patient' LIMIT 1
     RETURNING id::text AS id`,
    [email, hash],
  );
  const userId = users[0].id;

  const loginRes = await fetch(
    `${testServer.getBaseUrl()}/api/marketplace/auth/login`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    },
  );
  const loginData = await loginRes.json() as Record<string, unknown>;
  assertEquals(loginRes.status, 200);
  return { userId, token: String(loginData.access_token) };
}

async function cleanupMarketplaceUser(userId: string): Promise<void> {
  await testDb.execute(
    `DELETE FROM marketplace.orders WHERE buyer_user_id = $1::uuid`,
    [userId],
  );
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
}

async function supplierTablesReady(): Promise<boolean> {
  const rows = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_name = 'supplier_marketplace_listings'
     ) AS ok`,
  );
  return Boolean(rows[0]?.ok);
}

async function seedSupplierListing(
  availableQuantity: number,
): Promise<{ listingId: string; catalogId: string }> {
  const fixture = await simulateSupplierStockPayload(testDb, {
    availableQuantity,
    availabilityStatus: "available",
  });
  if ("payloadRejected" in fixture && fixture.payloadRejected) {
    throw new Error(fixture.reason);
  }
  return {
    listingId: fixture.listingId,
    catalogId: fixture.catalogId,
  };
}

async function authFetch(
  token: string,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  return fetch(`${testServer.getBaseUrl()}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init.headers as Record<string, string> | undefined),
    },
  });
}

async function addToCart(
  token: string,
  listingId: string,
  quantity = 1,
): Promise<{ cartId: string; itemId?: string }> {
  const res = await authFetch(token, "/api/marketplace/cart/items", {
    method: "POST",
    body: JSON.stringify({ listingId, quantity }),
  });
  assertEquals(res.status, 200);
  const body = await res.json() as Record<string, unknown>;
  const cart = body.cart as Record<string, unknown>;
  const items = cart.items as Array<Record<string, unknown>>;
  return {
    cartId: String(cart.id),
    itemId: items[0]?.id as string | undefined,
  };
}

checkoutTest("Marketplace checkout - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  await testServer.start();
});

checkoutTest("Marketplace checkout - requires marketplace session", async () => {
  const res = await fetch(`${testServer.getBaseUrl()}/api/marketplace/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  assertEquals(res.status, 401);
});

checkoutTest("Marketplace checkout - empty cart cannot checkout", async () => {
  const { token, userId } = await createMarketplaceUserToken();
  const res = await authFetch(token, "/api/marketplace/checkout", { method: "POST" });
  assertEquals(res.status, 400);
  const body = await res.json() as Record<string, unknown>;
  assertEquals(body.code, "EMPTY_CART");
  await cleanupMarketplaceUser(userId);
});

checkoutTest("Marketplace checkout - creates order and order_items", async () => {
  const { listingId } = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();
  await addToCart(token, listingId, 2);

  const res = await authFetch(token, "/api/marketplace/checkout", { method: "POST" });
  assertEquals(res.status, 200);
  const body = await res.json() as Record<string, unknown>;
  const order = body.order as Record<string, unknown>;
  assertExists(order.id);
  assertEquals(order.status, "awaiting_payment");
  assertEquals(order.paymentStatus, "pending");
  assertEquals(order.subtotalAmount, 3998);
  assertEquals(order.totalAmount, 3998);

  const items = order.items as Array<Record<string, unknown>>;
  assertEquals(items.length, 1);
  assertEquals(items[0].quantity, 2);
  assertEquals(items[0].unitPriceAmount, 1999);
  assertEquals(items[0].lineTotalAmount, 3998);

  const dbItems = await testDb.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM marketplace.order_items oi
     JOIN marketplace.orders o ON o.id = oi.order_id
     JOIN marketplace.customer_profiles p ON p.id = o.customer_profile_id
     WHERE p.user_id = $1::uuid`,
    [userId],
  );
  assertEquals(dbItems[0].n, 1);

  await cleanupMarketplaceUser(userId);
});

checkoutTest("Marketplace checkout - marks cart as converted", async () => {
  const { listingId } = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();
  const { cartId } = await addToCart(token, listingId, 1);

  const checkout = await authFetch(token, "/api/marketplace/checkout", {
    method: "POST",
  });
  assertEquals(checkout.status, 200);

  const carts = await testDb.query<{ status: string }>(
    `SELECT status FROM marketplace.carts WHERE id = $1::uuid`,
    [cartId],
  );
  assertEquals(carts[0].status, "converted");

  const active = await testDb.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM marketplace.carts c
     JOIN marketplace.customer_profiles p ON p.id = c.customer_profile_id
     WHERE p.user_id = $1::uuid AND c.status = 'active'`,
    [userId],
  );
  assertEquals(active[0].n, 0);

  await cleanupMarketplaceUser(userId);
});

checkoutTest("Marketplace checkout - revalidates stock on checkout", async () => {
  if (!(await supplierTablesReady())) return;

  const { listingId, catalogId } = await seedSupplierListing(5);
  const { token, userId } = await createMarketplaceUserToken();
  await addToCart(token, listingId, 3);

  await applySupplierStockPayloadToCatalog(testDb, catalogId, {
    availableQuantity: 2,
    availabilityStatus: "available",
  });

  const res = await authFetch(token, "/api/marketplace/checkout", { method: "POST" });
  assertEquals(res.status, 409);
  const body = await res.json() as Record<string, unknown>;
  assertEquals(body.code, "QUANTITY_EXCEEDS_AVAILABLE");

  await cleanupMarketplaceUser(userId);
});

checkoutTest("Marketplace checkout - rejects unavailable listing", async () => {
  const { listingId } = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();
  await addToCart(token, listingId, 1);

  await testDb.execute(
    `UPDATE pharmacy_marketplace_listings
     SET is_publicly_visible = false, status = 'draft'
     WHERE id = $1::uuid`,
    [listingId],
  );

  const res = await authFetch(token, "/api/marketplace/checkout", { method: "POST" });
  assertEquals(res.status, 409);
  const body = await res.json() as Record<string, unknown>;
  assertEquals(body.code, "LISTING_NOT_AVAILABLE");

  await cleanupMarketplaceUser(userId);
});

checkoutTest("Marketplace checkout - rejects quantity above stock", async () => {
  if (!(await supplierTablesReady())) return;

  const { listingId, catalogId } = await seedSupplierListing(2);
  const { token, userId } = await createMarketplaceUserToken();
  const add = await authFetch(token, "/api/marketplace/cart/items", {
    method: "POST",
    body: JSON.stringify({ listingId, quantity: 2 }),
  });
  assertEquals(add.status, 200);
  const added = await add.json() as Record<string, unknown>;
  const itemId = ((added.cart as Record<string, unknown>).items as Array<
    Record<string, unknown>
  >)[0].id as string;

  await applySupplierStockPayloadToCatalog(testDb, catalogId, {
    availableQuantity: 1,
    availabilityStatus: "available",
  });
  await testDb.execute(
    `UPDATE marketplace.cart_items SET quantity = 3 WHERE id = $1::uuid`,
    [itemId],
  );

  const checkout = await authFetch(token, "/api/marketplace/checkout", {
    method: "POST",
  });
  assertEquals(checkout.status, 409);
  const checkoutBody = await checkout.json() as Record<string, unknown>;
  assertEquals(checkoutBody.code, "QUANTITY_EXCEEDS_AVAILABLE");

  await cleanupMarketplaceUser(userId);
});

checkoutTest("Marketplace checkout - re-prices server-side", async () => {
  const { listingId } = await seedPublicListing({ price: 19.99 });
  const { token, userId } = await createMarketplaceUserToken();
  await addToCart(token, listingId, 1);

  await testDb.execute(
    `UPDATE pharmacy_marketplace_listings SET public_price = 24.50 WHERE id = $1::uuid`,
    [listingId],
  );
  await testDb.execute(
    `UPDATE pharmacy_stock_items SET sale_price = 24.50
     FROM pharmacy_marketplace_listings l
     WHERE l.stock_item_id = pharmacy_stock_items.id AND l.id = $1::uuid`,
    [listingId],
  );

  const res = await authFetch(token, "/api/marketplace/checkout", { method: "POST" });
  assertEquals(res.status, 200);
  const body = await res.json() as Record<string, unknown>;
  const order = body.order as Record<string, unknown>;
  assertEquals(order.subtotalAmount, 2450);
  const item = (order.items as Array<Record<string, unknown>>)[0];
  assertEquals(item.unitPriceAmount, 2450);

  await cleanupMarketplaceUser(userId);
});

checkoutTest("Marketplace checkout - user cannot read another customer order", async () => {
  const { listingId } = await seedPublicListing();
  const userA = await createMarketplaceUserToken();
  const userB = await createMarketplaceUserToken();
  await addToCart(userA.token, listingId, 1);

  const checkout = await authFetch(userA.token, "/api/marketplace/checkout", {
    method: "POST",
  });
  const checkoutBody = await checkout.json() as Record<string, unknown>;
  const orderId = String((checkoutBody.order as Record<string, unknown>).id);

  const forbidden = await authFetch(userB.token, `/api/marketplace/orders/${orderId}`);
  assertEquals(forbidden.status, 404);

  const list = await authFetch(userB.token, "/api/marketplace/orders");
  assertEquals(list.status, 200);
  const listBody = await list.json() as Record<string, unknown>;
  assertEquals((listBody.orders as unknown[]).length, 0);

  await cleanupMarketplaceUser(userA.userId);
  await cleanupMarketplaceUser(userB.userId);
});

checkoutTest("Marketplace checkout - response has no clinical or tenant-sensitive data", async () => {
  const { listingId } = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();
  await addToCart(token, listingId, 1);

  const res = await authFetch(token, "/api/marketplace/checkout", { method: "POST" });
  const body = await res.json() as Record<string, unknown>;
  assert(body.tenant_id === undefined);
  assert(body.memberships === undefined);
  assert(body.prescriptions === undefined);
  assert(body.clinical === undefined);

  const order = body.order as Record<string, unknown>;
  assert(order.buyerUserId === undefined);
  assert(order.customerProfileId === undefined);
  assert(order.sourceCartId === undefined);

  const item = (order.items as Array<Record<string, unknown>>)[0];
  assert(item.sellerTenantId === undefined);
  assert(item.productId === undefined);
  assert(item.seller_tenant_id === undefined);
  assert(item.product_id === undefined);

  await cleanupMarketplaceUser(userId);
});

checkoutTest("Marketplace checkout - converted cart cannot be mutated", async () => {
  const { listingId } = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();
  const { itemId } = await addToCart(token, listingId, 1);
  assertExists(itemId);

  const checkout = await authFetch(token, "/api/marketplace/checkout", { method: "POST" });
  assertEquals(checkout.status, 200);

  const patch = await authFetch(token, `/api/marketplace/cart/items/${itemId}`, {
    method: "PATCH",
    body: JSON.stringify({ quantity: 2 }),
  });
  assertEquals(patch.status, 404);

  const del = await authFetch(token, `/api/marketplace/cart/items/${itemId}`, {
    method: "DELETE",
  });
  assertEquals(del.status, 404);

  await cleanupMarketplaceUser(userId);
});

checkoutTest("Marketplace checkout - teardown", async () => {
  await testServer.stop();
  await testDb.close();
});
