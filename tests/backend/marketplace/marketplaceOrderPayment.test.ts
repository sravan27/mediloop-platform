/**
 * PR-8 — Marketplace order payment request (integration + service unit coverage).
 */
import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import {
  createMarketplaceOrderPaymentService,
  _resetMarketplaceOrderPaymentServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplaceOrderPaymentService.ts";
import type {
  MarketplaceStripeCheckoutClient,
  MarketplaceStripeCheckoutSession,
} from "../../../backend/modules/marketplace/services/marketplaceStripeCheckoutProvider.ts";
import { TestDb } from "../../utils/testDb.ts";
import { TestServer } from "../../utils/testServer.ts";

const PORT = 8023;
const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_137_oauth_authorization_codes.sql",
  "migration_138_marketplace_carts.sql",
  "migration_139_marketplace_orders.sql",
  "migration_140_marketplace_order_payment.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testServer = new TestServer(PORT);
const testDb = new TestDb();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const paymentTest = (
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
    const sql = await Deno.readTextFile(path);

    if (name.includes("140")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.columns
           WHERE table_schema = 'marketplace' AND table_name = 'orders'
             AND column_name = 'stripe_checkout_session_id'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(sql);
      continue;
    }
    if (name.includes("139")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = 'marketplace' AND table_name = 'orders'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(sql);
      continue;
    }
    if (name.includes("138")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = 'marketplace' AND table_name = 'carts'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(sql);
      continue;
    }
    if (name.includes("137")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = 'auth' AND table_name = 'oauth_authorization_codes'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(sql);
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
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = 'marketplace' AND table_name = 'customer_profiles'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(sql);
    }
  }
}

async function seedPublicListing(): Promise<string> {
  const tenantRows = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (id, name, schema, domain, tenant_type, is_active)
     VALUES (gen_random_uuid(), $1, $2, $3, 'pharmacy', true)
     RETURNING id::text AS id`,
    [
      `Payment Test Pharmacy ${Date.now()}`,
      `pharmacy_payment_${Date.now()}`,
      `payment-test-${Date.now()}.internal`,
    ],
  );
  const tenantId = tenantRows[0].id;

  const stockRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_stock_items (
       pharmacy_tenant_id, medication_code, medication_code_system, medication_name,
       quantity_available, availability_status, sale_price
     ) VALUES ($1::uuid, 'PAY-TEST-001', 'internal', 'Payment Test Product', 50, 'in_stock', 19.99)
     RETURNING id::text AS id`,
    [tenantId],
  );

  const listingRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_marketplace_listings (
       pharmacy_tenant_id, stock_item_id, regulatory_type, public_title, public_price,
       currency, status, visibility, compliance_status, is_publicly_visible, published_at
     ) VALUES ($1::uuid, $2::uuid, 'parapharmacy', 'Payment Test Listing', 19.99, 'EUR',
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
  const email = `payment-user-${Date.now()}@example.com`;
  const password = "PaymentTest!@#456";
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword(password);

  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, 'Payment Shopper', 'patient', r.id, true, true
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

async function checkoutOrder(token: string, listingId: string): Promise<string> {
  await authFetch(token, "/api/marketplace/cart/items", {
    method: "POST",
    body: JSON.stringify({ listingId, quantity: 1 }),
  });
  const res = await authFetch(token, "/api/marketplace/checkout", { method: "POST" });
  assertEquals(res.status, 200);
  const body = await res.json() as Record<string, unknown>;
  return String((body.order as Record<string, unknown>).id);
}

async function cleanupMarketplaceUser(userId: string): Promise<void> {
  await testDb.execute(
    `DELETE FROM marketplace.orders WHERE buyer_user_id = $1::uuid`,
    [userId],
  );
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
}

function makeMockStripeClient(): MarketplaceStripeCheckoutClient & {
  createCalls: number;
  lastParams: Record<string, unknown> | null;
  lastIdempotencyKey: string | null;
} {
  let createCalls = 0;
  let lastParams: Record<string, unknown> | null = null;
  let lastIdempotencyKey: string | null = null;
  const sessions = new Map<string, MarketplaceStripeCheckoutSession>();

  return {
    get createCalls() {
      return createCalls;
    },
    get lastParams() {
      return lastParams;
    },
    get lastIdempotencyKey() {
      return lastIdempotencyKey;
    },
    create(params, options) {
      createCalls += 1;
      lastParams = params;
      lastIdempotencyKey = options?.idempotencyKey ?? null;
      const id = createCalls === 1 ? "cs_test_unit_stub" : `cs_test_unit_${createCalls}`;
      const session: MarketplaceStripeCheckoutSession = {
        id,
        url: `https://checkout.stripe.test/c/pay/${id}`,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        status: "open",
      };
      sessions.set(id, session);
      return Promise.resolve(session);
    },
    retrieve(sessionId) {
      const stored = sessions.get(sessionId);
      if (stored) return Promise.resolve(stored);
      return Promise.resolve({
        id: sessionId,
        url: `https://checkout.stripe.test/c/pay/${sessionId}`,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        status: "open",
      });
    },
  };
}

paymentTest("Marketplace order payment - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  _resetMarketplaceOrderPaymentServiceForTests();
  await testServer.start();
});

paymentTest("Marketplace order payment - requires marketplace session", async () => {
  const res = await fetch(
    `${testServer.getBaseUrl()}/api/marketplace/orders/00000000-0000-4000-8000-000000000001/request-payment`,
    { method: "POST" },
  );
  assertEquals(res.status, 401);
});

paymentTest("Marketplace order payment - user cannot request payment for another order", async () => {
  const listingId = await seedPublicListing();
  const userA = await createMarketplaceUserToken();
  const userB = await createMarketplaceUserToken();
  const orderId = await checkoutOrder(userA.token, listingId);

  const forbidden = await authFetch(
    userB.token,
    `/api/marketplace/orders/${orderId}/request-payment`,
    { method: "POST" },
  );
  assertEquals(forbidden.status, 404);

  await cleanupMarketplaceUser(userA.userId);
  await cleanupMarketplaceUser(userB.userId);
});

paymentTest("Marketplace order payment - rejects non-awaiting-payment order", async () => {
  const listingId = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();
  const orderId = await checkoutOrder(token, listingId);

  await testDb.execute(
    `UPDATE marketplace.orders SET status = 'paid', payment_status = 'paid' WHERE id = $1::uuid`,
    [orderId],
  );

  const res = await authFetch(
    token,
    `/api/marketplace/orders/${orderId}/request-payment`,
    { method: "POST" },
  );
  assertEquals(res.status, 409);
  const body = await res.json() as Record<string, unknown>;
  assertEquals(body.code, "ORDER_NOT_PAYABLE");

  await cleanupMarketplaceUser(userId);
});

paymentTest("Marketplace order payment - creates Stripe session from order items", async () => {
  const listingId = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();
  const orderId = await checkoutOrder(token, listingId);

  const res = await authFetch(
    token,
    `/api/marketplace/orders/${orderId}/request-payment`,
    { method: "POST", body: JSON.stringify({ amount: 1 }) },
  );
  assertEquals(res.status, 200);
  const body = await res.json() as Record<string, unknown>;
  assertExists(body.checkoutUrl);
  assertEquals(body.orderId, orderId);
  assertEquals(
    String(body.checkoutUrl).startsWith("https://checkout.stripe.test/"),
    true,
  );

  const rows = await testDb.query<{ session_id: string; provider: string }>(
    `SELECT stripe_checkout_session_id AS session_id, payment_provider AS provider
     FROM marketplace.orders WHERE id = $1::uuid`,
    [orderId],
  );
  assertEquals(rows[0].provider, "stripe");
  assertExists(rows[0].session_id);

  await cleanupMarketplaceUser(userId);
});

paymentTest("Marketplace order payment - idempotent reuse of open session", async () => {
  const listingId = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();
  const orderId = await checkoutOrder(token, listingId);

  const first = await authFetch(
    token,
    `/api/marketplace/orders/${orderId}/request-payment`,
    { method: "POST" },
  );
  const firstBody = await first.json() as Record<string, unknown>;
  const second = await authFetch(
    token,
    `/api/marketplace/orders/${orderId}/request-payment`,
    { method: "POST" },
  );
  const secondBody = await second.json() as Record<string, unknown>;

  assertEquals(first.status, 200);
  assertEquals(second.status, 200);
  assertEquals(firstBody.checkoutUrl, secondBody.checkoutUrl);

  await cleanupMarketplaceUser(userId);
});

paymentTest("Marketplace order payment - service ignores client amount (unit)", async () => {
  _resetMarketplaceOrderPaymentServiceForTests();
  const mock = makeMockStripeClient();
  const service = createMarketplaceOrderPaymentService(mock);

  const listingId = await seedPublicListing();
  const { userId } = await createMarketplaceUserToken();

  const profileRows = await testDb.query<{ id: string }>(
    `SELECT id::text AS id FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
    [userId],
  );
  const profileId = profileRows[0].id;

  const orderRows = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.orders (
       customer_profile_id, buyer_user_id, status, currency,
       subtotal_amount, total_amount, payment_status
     ) VALUES ($1::uuid, $2::uuid, 'awaiting_payment', 'EUR', 1999, 1999, 'pending')
     RETURNING id::text AS id`,
    [profileId, userId],
  );
  const orderId = orderRows[0].id;

  await testDb.execute(
    `INSERT INTO marketplace.order_items (
       order_id, listing_id, seller_tenant_id, quantity,
       unit_price_amount, line_total_amount, currency, metadata
     )
     SELECT $1::uuid, $2::uuid, l.pharmacy_tenant_id, 1, 1999, 1999, 'EUR',
            '{"publicTitle":"Payment Test Listing"}'::jsonb
     FROM pharmacy_marketplace_listings l WHERE l.id = $2::uuid`,
    [orderId, listingId],
  );

  await service.requestPayment(userId, orderId, { totalAmount: 1, amount: 0.01 });

  assertEquals(mock.createCalls, 1);
  const lineItems = mock.lastParams?.line_items as Array<Record<string, unknown>>;
  assertEquals(
    (lineItems[0].price_data as Record<string, unknown>).unit_amount,
    1999,
  );

  const metadata = mock.lastParams?.metadata as Record<string, string>;
  assertEquals(metadata.marketplace_order_id, orderId);
  assertEquals(metadata.buyer_user_id, userId);
  assertEquals(metadata.customer_profile_id, profileId);
  assert(metadata.prescription_id === undefined);

  await cleanupMarketplaceUser(userId);
  _resetMarketplaceOrderPaymentServiceForTests();
});

paymentTest("Marketplace order payment - response has no clinical or tenant-sensitive data", async () => {
  const listingId = await seedPublicListing();
  const { token, userId } = await createMarketplaceUserToken();
  const orderId = await checkoutOrder(token, listingId);

  const res = await authFetch(
    token,
    `/api/marketplace/orders/${orderId}/request-payment`,
    { method: "POST" },
  );
  const body = await res.json() as Record<string, unknown>;
  assert(body.tenant_id === undefined);
  assert(body.sellerTenantId === undefined);
  assert(body.clinical === undefined);
  assert(body.prescriptions === undefined);
  assertExists(body.checkoutUrl);

  await cleanupMarketplaceUser(userId);
});

paymentTest("Marketplace order payment - teardown", async () => {
  await testServer.stop();
  await testDb.close();
  _resetMarketplaceOrderPaymentServiceForTests();
});
