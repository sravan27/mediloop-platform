/**
 * PR-13 — Marketplace delivery pricing engine tests.
 */

import {
  assert,
  assertEquals,
  assertExists,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import {
  AdminMarketplaceDeliveryPricingService,
  _resetAdminMarketplaceDeliveryPricingServiceForTests,
} from "../../../backend/modules/marketplace/services/adminMarketplaceDeliveryPricingService.ts";
import {
  calculateDeliveryFee,
  findBestActivePricingRule,
  MarketplaceDeliveryPricingError,
  MarketplaceDeliveryPricingService,
  _resetMarketplaceDeliveryPricingServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplaceDeliveryPricingService.ts";
import {
  createMarketplaceOrderPaymentService,
  MarketplaceOrderPaymentError,
  _resetMarketplaceOrderPaymentServiceForTests,
  _setMarketplaceStripeCheckoutClientForTests,
} from "../../../backend/modules/marketplace/services/marketplaceOrderPaymentService.ts";
import {
  MarketplaceSellerDeliveryCapabilitiesService,
  _resetMarketplaceSellerDeliveryCapabilitiesServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplaceSellerDeliveryCapabilitiesService.ts";
import type { MarketplaceStripeCheckoutClient } from "../../../backend/modules/marketplace/services/marketplaceStripeCheckoutProvider.ts";
import type { MarketplaceSellerActor } from "../../../backend/modules/marketplace/types/sellerFulfilment.ts";
import { TestDb } from "../../utils/testDb.ts";

const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_057_domain_event_outbox.sql",
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_139_marketplace_orders.sql",
  "migration_140_marketplace_order_payment.sql",
  "migration_144_marketplace_delivery_pricing.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();
const pricingService = new MarketplaceDeliveryPricingService();
const capabilitiesService = new MarketplaceSellerDeliveryCapabilitiesService();
const adminPricingService = new AdminMarketplaceDeliveryPricingService();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({
  ...testOpts,
  name: "calculateDeliveryFee — pickup is always zero",
  fn() {
    const result = calculateDeliveryFee("pickup", 5000, null);
    assertEquals(result.feeAmount, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "calculateDeliveryFee — free delivery threshold zeroes fee",
  fn() {
    const result = calculateDeliveryFee("carrier_delivery", 2000, {
      id: "rule-1",
      country: "FR",
      region: null,
      delivery_method: "carrier_delivery",
      base_fee_amount: 690,
      free_delivery_threshold_amount: 1500,
      currency: "EUR",
      priority: 100,
    });
    assertEquals(result.feeAmount, 0);
    assertEquals(result.freeDeliveryApplied, true);
  },
});

const pricingTest = (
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
    if (name.includes("144")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.columns
           WHERE table_schema = 'marketplace' AND table_name = 'orders'
             AND column_name = 'delivery_fee_amount'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(sql);
      continue;
    }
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
      if (!(await tableExists("marketplace", "orders"))) await testDb.query(sql);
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
      continue;
    }
    if (name.includes("057")) {
      if (!(await tableExists("public", "domain_event_outbox"))) {
        await testDb.query(sql);
      }
    }
  }
}

async function createPharmacyTenant(label: string): Promise<string> {
  const rows = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (name, schema, domain, tenant_type, is_active)
     VALUES ($1, $2, $3, 'pharmacy', true)
     RETURNING id::text AS id`,
    [
      `${label} ${Date.now()}`,
      `pharm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      `${label.toLowerCase().replace(/\s+/g, "-")}-${Date.now()}.internal`,
    ],
  );
  return rows[0].id;
}

async function createBuyer(): Promise<{ userId: string; profileId: string }> {
  const email = `buyer-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword("BuyerTest!@#456");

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

async function seedAwaitingPaymentOrder(
  sellerTenantId: string,
  subtotal = 1999,
): Promise<{ orderId: string; userId: string }> {
  const buyer = await createBuyer();
  const orderRows = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.orders (
       customer_profile_id, buyer_user_id, status, currency,
       subtotal_amount, total_amount, payment_status
     ) VALUES ($1::uuid, $2::uuid, 'awaiting_payment', 'EUR', $3, $3, 'pending')
     RETURNING id::text AS id`,
    [buyer.profileId, buyer.userId, subtotal],
  );
  const orderId = orderRows[0].id;

  await testDb.execute(
    `INSERT INTO marketplace.order_items (
       order_id, listing_id, seller_tenant_id, quantity,
       unit_price_amount, line_total_amount, currency, metadata
     ) VALUES (
       $1::uuid, gen_random_uuid(), $2::uuid, 1,
       $3, $3, 'EUR', '{"publicTitle":"Test product"}'::jsonb
     )`,
    [orderId, sellerTenantId, subtotal],
  );

  return { orderId, userId: buyer.userId };
}

function pharmacyActor(tenantId: string): MarketplaceSellerActor {
  return {
    userId: crypto.randomUUID(),
    tenantId,
    membershipId: crypto.randomUUID(),
    tenantType: "pharmacy",
    role: "pharmacy_owner",
  };
}

const quoteAddress = {
  country: "FR",
  postalCode: "54000",
  city: "Nancy",
};

async function enableLocalDelivery(sellerTenantId: string): Promise<void> {
  await testDb.execute(
    `INSERT INTO marketplace.supplier_delivery_capabilities (
       seller_tenant_id, pickup_enabled, local_delivery_enabled, carrier_delivery_enabled
     ) VALUES ($1::uuid, true, true, true)
     ON CONFLICT (seller_tenant_id) DO UPDATE SET local_delivery_enabled = true`,
    [sellerTenantId],
  );
}

async function cleanupOrder(orderId: string, userId: string): Promise<void> {
  await testDb.execute(`DELETE FROM marketplace.order_items WHERE order_id = $1::uuid`, [
    orderId,
  ]);
  await testDb.execute(`DELETE FROM marketplace.orders WHERE id = $1::uuid`, [orderId]);
  await testDb.execute(
    `DELETE FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
    [userId],
  );
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
}

function mockStripeClient(): MarketplaceStripeCheckoutClient & {
  lastLineItems: Array<Record<string, unknown>>;
} {
  const state = { lastLineItems: [] as Array<Record<string, unknown>> };
  return {
    get lastLineItems() {
      return state.lastLineItems;
    },
    create(params) {
      state.lastLineItems = (params.line_items as Array<Record<string, unknown>>) ?? [];
      return Promise.resolve({
        id: "cs_test_delivery",
        url: "https://checkout.stripe.test/cs_test_delivery",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        status: "open",
      });
    },
    retrieve(sessionId) {
      return Promise.resolve({
        id: sessionId,
        url: `https://checkout.stripe.test/${sessionId}`,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        status: "open",
      });
    },
  };
}

pricingTest("Marketplace delivery pricing - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  _resetMarketplaceDeliveryPricingServiceForTests();
  _resetMarketplaceSellerDeliveryCapabilitiesServiceForTests();
  _resetAdminMarketplaceDeliveryPricingServiceForTests();
  _resetMarketplaceOrderPaymentServiceForTests();
});

pricingTest("pickup quote returns 0", async () => {
  const seller = await createPharmacyTenant("Pickup Quote");
  const { orderId, userId } = await seedAwaitingPaymentOrder(seller);

  const quote = await pricingService.quoteDelivery(userId, {
    orderId,
    deliveryMethod: "pickup",
    shippingAddress: quoteAddress,
  });

  assertEquals(quote.deliveryFeeAmount, 0);
  assertEquals(quote.deliveryMethod, "pickup");

  await cleanupOrder(orderId, userId);
});

pricingTest("carrier delivery quote uses active pricing rule", async () => {
  const seller = await createPharmacyTenant("Carrier Quote");
  const { orderId, userId } = await seedAwaitingPaymentOrder(seller);

  const quote = await pricingService.quoteDelivery(userId, {
    orderId,
    deliveryMethod: "carrier_delivery",
    shippingAddress: quoteAddress,
  });

  assertEquals(quote.deliveryFeeAmount, 690);
  assertExists(quote.ruleId);

  await cleanupOrder(orderId, userId);
});

pricingTest("local delivery quote uses active pricing rule", async () => {
  const seller = await createPharmacyTenant("Local Quote");
  await enableLocalDelivery(seller);
  const { orderId, userId } = await seedAwaitingPaymentOrder(seller);

  const quote = await pricingService.quoteDelivery(userId, {
    orderId,
    deliveryMethod: "local_delivery",
    shippingAddress: quoteAddress,
  });

  assertEquals(quote.deliveryFeeAmount, 490);
  assertExists(quote.ruleId);

  await cleanupOrder(orderId, userId);
});

pricingTest("higher-priority rule wins", async () => {
  const created = await adminPricingService.createRule({
    country: "FR",
    deliveryMethod: "carrier_delivery",
    baseFeeAmount: 999,
    priority: 200,
  });

  const rule = await findBestActivePricingRule("FR", "carrier_delivery", null);
  assertEquals(rule?.id, created.rule.id);
  assertEquals(rule?.base_fee_amount, 999);

  await testDb.execute(
    `DELETE FROM marketplace.delivery_pricing_rules WHERE id = $1::uuid`,
    [created.rule.id],
  );
});

pricingTest("free delivery threshold applies", async () => {
  const created = await adminPricingService.createRule({
    country: "DE",
    deliveryMethod: "carrier_delivery",
    baseFeeAmount: 800,
    freeDeliveryThresholdAmount: 1000,
    priority: 50,
  });

  const feeBelow = calculateDeliveryFee("carrier_delivery", 500, {
    id: created.rule.id,
    country: "DE",
    region: null,
    delivery_method: "carrier_delivery",
    base_fee_amount: 800,
    free_delivery_threshold_amount: 1000,
    currency: "EUR",
    priority: 50,
  });
  assertEquals(feeBelow.feeAmount, 800);
  assertEquals(feeBelow.freeDeliveryApplied, false);

  const feeAbove = calculateDeliveryFee("carrier_delivery", 1500, {
    id: created.rule.id,
    country: "DE",
    region: null,
    delivery_method: "carrier_delivery",
    base_fee_amount: 800,
    free_delivery_threshold_amount: 1000,
    currency: "EUR",
    priority: 50,
  });
  assertEquals(feeAbove.feeAmount, 0);
  assertEquals(feeAbove.freeDeliveryApplied, true);

  await testDb.execute(
    `DELETE FROM marketplace.delivery_pricing_rules WHERE id = $1::uuid`,
    [created.rule.id],
  );
});

pricingTest("buyer cannot quote another buyer order", async () => {
  const seller = await createPharmacyTenant("Quote Other");
  const { orderId, userId } = await seedAwaitingPaymentOrder(seller);
  const other = await createBuyer();

  await assertRejects(
    () =>
      pricingService.quoteDelivery(other.userId, {
        orderId,
        deliveryMethod: "pickup",
        shippingAddress: quoteAddress,
      }),
    MarketplaceDeliveryPricingError,
    "Order not found",
  );

  await cleanupOrder(orderId, userId);
});

pricingTest("seller capability disables unsupported method", async () => {
  const seller = await createPharmacyTenant("Cap Disabled");
  const { orderId, userId } = await seedAwaitingPaymentOrder(seller);

  await capabilitiesService.updateCapabilities(pharmacyActor(seller), {
    localDeliveryEnabled: false,
  });

  await assertRejects(
    () =>
      pricingService.quoteDelivery(userId, {
        orderId,
        deliveryMethod: "local_delivery",
        shippingAddress: quoteAddress,
      }),
    MarketplaceDeliveryPricingError,
    "not available",
  );

  await cleanupOrder(orderId, userId);
});

pricingTest("seller cannot set final delivery fee", async () => {
  const seller = await createPharmacyTenant("Cap Fee Block");

  await assertRejects(
    () =>
      capabilitiesService.updateCapabilities(pharmacyActor(seller), {
        baseFeeAmount: 100,
      }),
    PrescriptionServiceError,
    "cannot set delivery fees",
  );
});

pricingTest("superadmin can create and update pricing rule", async () => {
  const created = await adminPricingService.createRule({
    country: "BE",
    deliveryMethod: "carrier_delivery",
    baseFeeAmount: 750,
    priority: 10,
  });
  assertEquals(created.rule.baseFeeAmount, 750);

  const updated = await adminPricingService.updateRule(created.rule.id, {
    baseFeeAmount: 850,
    isActive: true,
  });
  assertEquals(updated.rule.baseFeeAmount, 850);

  await adminPricingService.deleteRule(created.rule.id);
});

pricingTest("payment request includes delivery fee", async () => {
  const seller = await createPharmacyTenant("Pay Delivery");
  const { orderId, userId } = await seedAwaitingPaymentOrder(seller);
  const client = mockStripeClient();
  _setMarketplaceStripeCheckoutClientForTests(client);
  const paymentService = createMarketplaceOrderPaymentService(client);

  await pricingService.quoteDelivery(userId, {
    orderId,
    deliveryMethod: "carrier_delivery",
    shippingAddress: quoteAddress,
  });

  await paymentService.requestPayment(userId, orderId, {});

  assertEquals(client.lastLineItems.length, 2);
  const deliveryLine = client.lastLineItems[1];
  assertEquals(
    ((deliveryLine.price_data as Record<string, unknown>).unit_amount),
    690,
  );

  _setMarketplaceStripeCheckoutClientForTests(null);
  await cleanupOrder(orderId, userId);
});

pricingTest("client-supplied delivery fee is ignored", async () => {
  const seller = await createPharmacyTenant("Pay Ignore Client");
  const { orderId, userId } = await seedAwaitingPaymentOrder(seller);

  await pricingService.quoteDelivery(userId, {
    orderId,
    deliveryMethod: "carrier_delivery",
    shippingAddress: quoteAddress,
  });

  await testDb.execute(
    `UPDATE marketplace.orders SET delivery_fee_amount = 690, total_amount = subtotal_amount + 690
     WHERE id = $1::uuid`,
    [orderId],
  );

  const client = mockStripeClient();
  _setMarketplaceStripeCheckoutClientForTests(client);
  const paymentService = createMarketplaceOrderPaymentService(client);

  await paymentService.requestPayment(userId, orderId, {
    deliveryFeeAmount: 1,
  });

  assertEquals(
    ((client.lastLineItems[1].price_data as Record<string, unknown>).unit_amount),
    690,
  );

  _setMarketplaceStripeCheckoutClientForTests(null);
  await cleanupOrder(orderId, userId);
});

pricingTest("missing delivery quote blocks carrier payment", async () => {
  const seller = await createPharmacyTenant("Pay No Quote");
  const { orderId, userId } = await seedAwaitingPaymentOrder(seller);
  const client = mockStripeClient();
  _setMarketplaceStripeCheckoutClientForTests(client);
  const paymentService = createMarketplaceOrderPaymentService(client);

  await assertRejects(
    () => paymentService.requestPayment(userId, orderId, {}),
    MarketplaceOrderPaymentError,
    "delivery quote",
  );

  _setMarketplaceStripeCheckoutClientForTests(null);
  await cleanupOrder(orderId, userId);
});

pricingTest("no delivery fee required for pickup payment", async () => {
  const seller = await createPharmacyTenant("Pay Pickup");
  const { orderId, userId } = await seedAwaitingPaymentOrder(seller);
  const client = mockStripeClient();
  _setMarketplaceStripeCheckoutClientForTests(client);
  const paymentService = createMarketplaceOrderPaymentService(client);

  await paymentService.requestPayment(userId, orderId, { deliveryMethod: "pickup" });

  assertEquals(client.lastLineItems.length, 1);

  const order = await testDb.query<{ delivery_method: string; delivery_fee_amount: number }>(
    `SELECT delivery_method, delivery_fee_amount FROM marketplace.orders WHERE id = $1::uuid`,
    [orderId],
  );
  assertEquals(order[0]?.delivery_method, "pickup");
  assertEquals(order[0]?.delivery_fee_amount, 0);

  _setMarketplaceStripeCheckoutClientForTests(null);
  await cleanupOrder(orderId, userId);
});

pricingTest("no clinical or payout data exposed in quote", async () => {
  const seller = await createPharmacyTenant("Quote Safe");
  const { orderId, userId } = await seedAwaitingPaymentOrder(seller);

  await testDb.execute(
    `UPDATE marketplace.order_items
     SET metadata = metadata || '{"diagnosisCode":"E11","payoutAccountId":"acct_x"}'::jsonb
     WHERE order_id = $1::uuid`,
    [orderId],
  );

  const quote = await pricingService.quoteDelivery(userId, {
    orderId,
    deliveryMethod: "pickup",
    shippingAddress: quoteAddress,
  });

  const json = JSON.stringify(quote);
  assert(!json.includes("diagnosisCode"));
  assert(!json.includes("payoutAccountId"));
  assert(!json.includes("prescription"));

  await cleanupOrder(orderId, userId);
});
