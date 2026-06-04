/**
 * PR-5 — Marketplace server cart + guest merge
 */
import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { TestDb } from "../../utils/testDb.ts";
import { TestServer } from "../../utils/testServer.ts";

const PORT = 8019;
const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_137_oauth_authorization_codes.sql",
  "migration_138_marketplace_carts.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testServer = new TestServer(PORT);
const testDb = new TestDb();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const cartTest = (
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

async function seedPublicListing(): Promise<string> {
  const tenantRows = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (id, name, schema, domain, tenant_type, is_active)
     VALUES (gen_random_uuid(), $1, $2, $3, 'pharmacy', true)
     RETURNING id::text AS id`,
    [
      `Cart Test Pharmacy ${Date.now()}`,
      `pharmacy_cart_${Date.now()}`,
      `cart-test-${Date.now()}.internal`,
    ],
  );
  const tenantId = tenantRows[0].id;

  const stockRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_stock_items (
       pharmacy_tenant_id, medication_code, medication_code_system, medication_name,
       quantity_available, availability_status, sale_price
     ) VALUES ($1::uuid, 'CART-TEST-001', 'internal', 'Cart Test Product', 50, 'in_stock', 19.99)
     RETURNING id::text AS id`,
    [tenantId],
  );

  const listingRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_marketplace_listings (
       pharmacy_tenant_id, stock_item_id, regulatory_type, public_title, public_price,
       currency, status, visibility, compliance_status, is_publicly_visible, published_at
     ) VALUES ($1::uuid, $2::uuid, 'parapharmacy', 'Cart Test Listing', 19.99, 'EUR',
       'published', 'public', 'eligible', true, now())
     RETURNING id::text AS id`,
    [tenantId, stockRows[0].id],
  );

  return listingRows[0].id;
}

async function createMarketplaceUserToken(): Promise<{
  userId: string;
  token: string;
}> {
  const email = `cart-user-${Date.now()}@example.com`;
  const password = "CartTest!@#456";
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword(password);

  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, 'Cart Shopper', 'patient', r.id, true, true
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

cartTest("Marketplace cart - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  await testServer.start();
});

cartTest("Marketplace cart - get or create active cart", async () => {
  const { token, userId } = await createMarketplaceUserToken();
  const res = await authFetch(token, "/api/marketplace/cart");
  assertEquals(res.status, 200);
  const body = await res.json() as Record<string, unknown>;
  const cart = body.cart as Record<string, unknown>;
  assertExists(cart.id);
  assertEquals((cart.items as unknown[]).length, 0);

  const carts = await testDb.query(
    `SELECT COUNT(*)::int AS n FROM marketplace.carts c
     JOIN marketplace.customer_profiles p ON p.id = c.customer_profile_id
     WHERE p.user_id = $1::uuid AND c.status = 'active'`,
    [userId],
  );
  assertEquals(carts[0].n, 1);
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

cartTest("Marketplace cart - add item and increment duplicate listing", async () => {
  const listingId = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();

  const add1 = await authFetch(token, "/api/marketplace/cart/items", {
    method: "POST",
    body: JSON.stringify({ listingId, quantity: 1 }),
  });
  assertEquals(add1.status, 200);
  const add2 = await authFetch(token, "/api/marketplace/cart/items", {
    method: "POST",
    body: JSON.stringify({ listingId, quantity: 2 }),
  });
  assertEquals(add2.status, 200);
  const body = await add2.json() as Record<string, unknown>;
  const items = (body.cart as Record<string, unknown>).items as Array<
    Record<string, unknown>
  >;
  assertEquals(items.length, 1);
  assertEquals(items[0].quantity, 3);
  assertEquals(items[0].unitPriceAmount, 1999);

  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

cartTest("Marketplace cart - patch quantity and delete at zero", async () => {
  const listingId = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();
  const add = await authFetch(token, "/api/marketplace/cart/items", {
    method: "POST",
    body: JSON.stringify({ listingId, quantity: 2 }),
  });
  const added = await add.json() as Record<string, unknown>;
  const itemId = ((added.cart as Record<string, unknown>).items as Array<
    Record<string, unknown>
  >)[0].id as string;

  const patch = await authFetch(token, `/api/marketplace/cart/items/${itemId}`, {
    method: "PATCH",
    body: JSON.stringify({ quantity: 5 }),
  });
  assertEquals(patch.status, 200);

  const zero = await authFetch(token, `/api/marketplace/cart/items/${itemId}`, {
    method: "PATCH",
    body: JSON.stringify({ quantity: 0 }),
  });
  assertEquals(zero.status, 200);
  const cleared = await zero.json() as Record<string, unknown>;
  assertEquals(
    ((cleared.cart as Record<string, unknown>).items as unknown[]).length,
    0,
  );

  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

cartTest("Marketplace cart - delete item", async () => {
  const listingId = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();
  const add = await authFetch(token, "/api/marketplace/cart/items", {
    method: "POST",
    body: JSON.stringify({ listingId, quantity: 1 }),
  });
  const added = await add.json() as Record<string, unknown>;
  const itemId = ((added.cart as Record<string, unknown>).items as Array<
    Record<string, unknown>
  >)[0].id as string;

  const del = await authFetch(token, `/api/marketplace/cart/items/${itemId}`, {
    method: "DELETE",
  });
  assertEquals(del.status, 200);
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

cartTest("Marketplace cart - other user cannot modify item", async () => {
  const listingId = await seedPublicListing();
  const userA = await createMarketplaceUserToken();
  const userB = await createMarketplaceUserToken();

  const add = await authFetch(userA.token, "/api/marketplace/cart/items", {
    method: "POST",
    body: JSON.stringify({ listingId, quantity: 1 }),
  });
  const added = await add.json() as Record<string, unknown>;
  const itemId = ((added.cart as Record<string, unknown>).items as Array<
    Record<string, unknown>
  >)[0].id as string;

  const forbidden = await authFetch(
    userB.token,
    `/api/marketplace/cart/items/${itemId}`,
    { method: "DELETE" },
  );
  assertEquals(forbidden.status, 404);

  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userA.userId]);
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userB.userId]);
});

cartTest("Marketplace cart - guest merge creates items and merges duplicates", async () => {
  const listingId = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();

  const merge = await authFetch(token, "/api/marketplace/cart/merge", {
    method: "POST",
    body: JSON.stringify({
      items: [
        { listingId, quantity: 2 },
        { listingId, quantity: 3 },
      ],
    }),
  });
  assertEquals(merge.status, 200);
  const body = await merge.json() as Record<string, unknown>;
  const items = (body.cart as Record<string, unknown>).items as Array<
    Record<string, unknown>
  >;
  assertEquals(items.length, 1);
  assertEquals(items[0].quantity, 5);

  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

cartTest("Marketplace cart - merge ignores invalid listings", async () => {
  const listingId = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();
  const fakeId = "00000000-0000-4000-8000-000000000099";

  const merge = await authFetch(token, "/api/marketplace/cart/merge", {
    method: "POST",
    body: JSON.stringify({
      items: [
        { listingId, quantity: 1 },
        { listingId: fakeId, quantity: 9 },
      ],
    }),
  });
  assertEquals(merge.status, 200);
  const body = await merge.json() as Record<string, unknown>;
  assertEquals(
    ((body.cart as Record<string, unknown>).items as unknown[]).length,
    1,
  );
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

cartTest("Marketplace cart - guest supplied price ignored on add", async () => {
  const listingId = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();

  const add = await authFetch(token, "/api/marketplace/cart/items", {
    method: "POST",
    body: JSON.stringify({
      listingId,
      quantity: 1,
      unitPriceAmount: 1,
      price: 0.01,
    }),
  });
  assertEquals(add.status, 200);
  const body = await add.json() as Record<string, unknown>;
  const item = ((body.cart as Record<string, unknown>).items as Array<
    Record<string, unknown>
  >)[0];
  assertEquals(item.unitPriceAmount, 1999);

  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

cartTest("Marketplace cart - response has no clinical or tenant-sensitive data", async () => {
  const listingId = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();
  const res = await authFetch(token, "/api/marketplace/cart/items", {
    method: "POST",
    body: JSON.stringify({ listingId, quantity: 1 }),
  });
  const body = await res.json() as Record<string, unknown>;
  assert(body.tenant_id === undefined);
  assert(body.memberships === undefined);
  assert(body.prescriptions === undefined);
  assert(body.clinical === undefined);
  const item = ((body.cart as Record<string, unknown>).items as Array<
    Record<string, unknown>
  >)[0];
  assert(item.sellerTenantId === undefined);
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
});

cartTest("Marketplace cart - teardown", async () => {
  await testServer.stop();
  await testDb.close();
});
