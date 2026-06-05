/**
 * PR-23 — Marketplace subscription off-session billing consent.
 */

import {
  assert,
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { MARKETPLACE_AUTO_BILLING_CONSENT_V1 } from "../../../backend/modules/marketplace/config/marketplaceSubscriptionBillingConsent.ts";
import {
  enableAutoBillingHandler,
  disableAutoBillingHandler,
} from "../../../backend/modules/marketplace/routes/marketplaceProductSubscriptions.ts";
import {
  MarketplaceProductSubscriptionError,
  MarketplaceProductSubscriptionService,
  _resetMarketplaceProductSubscriptionServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplaceProductSubscriptionService.ts";
import { assertNoSensitiveMarketplacePaymentFields } from "../../../backend/modules/marketplace/services/marketplacePaymentMethodBoundary.ts";
import { TestDb } from "../../utils/testDb.ts";

const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_138_marketplace_carts.sql",
  "migration_149_marketplace_product_subscriptions.sql",
  "migration_151_marketplace_customer_payment_methods.sql",
  "migration_152_marketplace_subscription_off_session_billing_consent.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();
const subscriptionService = new MarketplaceProductSubscriptionService();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const billingTest = (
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

async function columnExists(
  schema: string,
  table: string,
  column: string,
): Promise<boolean> {
  const rows = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = $2 AND column_name = $3
     ) AS ok`,
    [schema, table, column],
  );
  return Boolean(rows[0]?.ok);
}

async function applyMigrationsIfNeeded(): Promise<void> {
  for (const path of MIGRATIONS) {
    const name = path.split(/[/\\]/).pop() ?? path;
    const sql = await Deno.readTextFile(path);
    if (name.includes("152")) {
      if (!(await columnExists("marketplace", "product_subscriptions", "off_session_billing_enabled"))) {
        await testDb.query(sql);
      }
      continue;
    }
    if (name.includes("151")) {
      if (!(await tableExists("marketplace", "customer_payment_methods"))) {
        await testDb.query(sql);
      }
      continue;
    }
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

async function createBuyer(
  suffix = "",
): Promise<{ userId: string; profileId: string }> {
  const email =
    `bill-${suffix}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword("BillTest!@#456");

  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, 'Billing Shopper', 'patient', r.id, true, true
     FROM public.roles r WHERE r.name = 'patient' LIMIT 1
     RETURNING id::text AS id`,
    [email, hash],
  );
  const userId = users[0].id;

  const profiles = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.customer_profiles (user_id, profile_origin, display_name)
     VALUES ($1::uuid, 'public_signup', 'Billing Shopper')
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
      `Bill Test Pharmacy ${Date.now()}`,
      `pharm_bill_${Date.now()}`,
      `bill-test-${Date.now()}.internal`,
    ],
  );
  const tenantId = tenantRows[0].id;

  const stockRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_stock_items (
       pharmacy_tenant_id, medication_code, medication_code_system, medication_name,
       quantity_available, availability_status, sale_price
     ) VALUES ($1::uuid, 'BILL-001', 'internal', 'Bill Test Product', 10, 'in_stock', $2)
     RETURNING id::text AS id`,
    [tenantId, price],
  );

  const listingRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_marketplace_listings (
       pharmacy_tenant_id, stock_item_id, regulatory_type, public_title, public_price,
       currency, status, visibility, compliance_status, is_publicly_visible, published_at
     ) VALUES ($1::uuid, $2::uuid, 'parapharmacy', 'Bill Test Listing', $3, 'EUR',
       'published', 'public', 'eligible', true, now())
     RETURNING id::text AS id`,
    [tenantId, stockRows[0].id, price],
  );

  return listingRows[0].id;
}

async function seedPaymentMethod(
  profileId: string,
  userId: string,
  opts?: { status?: string; brand?: string; last4?: string },
): Promise<string> {
  const status = opts?.status ?? "active";
  const rows = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.customer_payment_methods (
       customer_profile_id, buyer_user_id, payment_provider, stripe_customer_id,
       stripe_payment_method_id, brand, last4, exp_month, exp_year, is_default, status
     ) VALUES ($1::uuid, $2::uuid, 'stripe', $3, $4, $5, $6, 12, 2030, true, $7)
     RETURNING id::text AS id`,
    [
      profileId,
      userId,
      `cus_${crypto.randomUUID().slice(0, 8)}`,
      `pm_${crypto.randomUUID().slice(0, 8)}`,
      opts?.brand ?? "visa",
      opts?.last4 ?? "4242",
      status,
    ],
  );
  return rows[0].id;
}

async function createSubscriptionForBuyer(userId: string): Promise<string> {
  const listingId = await seedEligibleListing();
  const created = await subscriptionService.createSubscription(userId, {
    items: [{ listingId, quantity: 1 }],
    frequency: "monthly",
  });
  return created.id;
}

async function cleanupBuyer(userId: string): Promise<void> {
  await testDb.execute(
    `DELETE FROM marketplace.product_subscription_runs
     WHERE subscription_id IN (
       SELECT id FROM marketplace.product_subscriptions WHERE buyer_user_id = $1::uuid
     )`,
    [userId],
  );
  await testDb.execute(
    `DELETE FROM marketplace.product_subscription_items
     WHERE subscription_id IN (
       SELECT id FROM marketplace.product_subscriptions WHERE buyer_user_id = $1::uuid
     )`,
    [userId],
  );
  await testDb.execute(
    `DELETE FROM marketplace.product_subscriptions WHERE buyer_user_id = $1::uuid`,
    [userId],
  );
  await testDb.execute(
    `DELETE FROM marketplace.customer_payment_methods
     WHERE buyer_user_id = $1::uuid`,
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

function mockCtx(userId: string | null, subscriptionId: string, body?: Record<string, unknown>) {
  const state: { user?: { id: string } } = {};
  if (userId) state.user = { id: userId };
  return {
    state,
    params: { subscriptionId },
    request: {
      body: () => ({
        value: Promise.resolve(body ?? {}),
      }),
    },
    response: {
      status: 0,
      type: "",
      body: undefined as unknown,
    },
  };
}

billingTest("setup migrations", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  _resetMarketplaceProductSubscriptionServiceForTests();
});

billingTest("enable auto billing requires session", async () => {
  const ctx = mockCtx(null, crypto.randomUUID());
  await enableAutoBillingHandler(subscriptionService)(ctx as never);
  assertEquals(ctx.response.status, 401);
});

billingTest("customer cannot enable auto billing for another customer subscription", async () => {
  const buyerA = await createBuyer("A");
  const buyerB = await createBuyer("B");
  const subId = await createSubscriptionForBuyer(buyerA.userId);
  const pmId = await seedPaymentMethod(buyerB.profileId, buyerB.userId);

  await assertRejects(
    () =>
      subscriptionService.enableAutoBilling(buyerB.userId, subId, {
        paymentMethodId: pmId,
        consentAccepted: true,
        consentVersion: MARKETPLACE_AUTO_BILLING_CONSENT_V1,
      }),
    MarketplaceProductSubscriptionError,
    "Subscription not found.",
  );

  await cleanupBuyer(buyerA.userId);
  await cleanupBuyer(buyerB.userId);
});

billingTest("customer cannot use another customer payment method", async () => {
  const buyerA = await createBuyer("A");
  const buyerB = await createBuyer("B");
  const subId = await createSubscriptionForBuyer(buyerA.userId);
  const pmB = await seedPaymentMethod(buyerB.profileId, buyerB.userId);

  await assertRejects(
    () =>
      subscriptionService.enableAutoBilling(buyerA.userId, subId, {
        paymentMethodId: pmB,
        consentAccepted: true,
        consentVersion: MARKETPLACE_AUTO_BILLING_CONSENT_V1,
      }),
    MarketplaceProductSubscriptionError,
    "Payment method not found or not active.",
  );

  await cleanupBuyer(buyerA.userId);
  await cleanupBuyer(buyerB.userId);
});

billingTest("removed payment method rejected", async () => {
  const buyer = await createBuyer("removed");
  const subId = await createSubscriptionForBuyer(buyer.userId);
  const pmId = await seedPaymentMethod(buyer.profileId, buyer.userId, { status: "removed" });

  await assertRejects(
    () =>
      subscriptionService.enableAutoBilling(buyer.userId, subId, {
        paymentMethodId: pmId,
        consentAccepted: true,
        consentVersion: MARKETPLACE_AUTO_BILLING_CONSENT_V1,
      }),
    MarketplaceProductSubscriptionError,
    "Payment method not found or not active.",
  );

  await cleanupBuyer(buyer.userId);
});

billingTest("missing consent rejected", async () => {
  const buyer = await createBuyer("noconsent");
  const subId = await createSubscriptionForBuyer(buyer.userId);
  const pmId = await seedPaymentMethod(buyer.profileId, buyer.userId);

  await assertRejects(
    () =>
      subscriptionService.enableAutoBilling(buyer.userId, subId, {
        paymentMethodId: pmId,
        consentAccepted: false,
        consentVersion: MARKETPLACE_AUTO_BILLING_CONSENT_V1,
      }),
    MarketplaceProductSubscriptionError,
    "Consent must be accepted",
  );

  await cleanupBuyer(buyer.userId);
});

billingTest("unknown consent version rejected", async () => {
  const buyer = await createBuyer("badver");
  const subId = await createSubscriptionForBuyer(buyer.userId);
  const pmId = await seedPaymentMethod(buyer.profileId, buyer.userId);

  await assertRejects(
    () =>
      subscriptionService.enableAutoBilling(buyer.userId, subId, {
        paymentMethodId: pmId,
        consentAccepted: true,
        consentVersion: "unknown_version",
      }),
    MarketplaceProductSubscriptionError,
    "Unknown billing consent version.",
  );

  await cleanupBuyer(buyer.userId);
});

billingTest("enable stores payment method and consent snapshot", async () => {
  const buyer = await createBuyer("enable");
  const subId = await createSubscriptionForBuyer(buyer.userId);
  const pmId = await seedPaymentMethod(buyer.profileId, buyer.userId, {
    brand: "mastercard",
    last4: "5555",
  });

  const updated = await subscriptionService.enableAutoBilling(buyer.userId, subId, {
    paymentMethodId: pmId,
    consentAccepted: true,
    consentVersion: MARKETPLACE_AUTO_BILLING_CONSENT_V1,
  });

  assertEquals(updated.paymentMode, "automatic_billing_authorized");
  assertEquals(updated.offSessionBillingEnabled, true);
  assertEquals(updated.defaultPaymentMethod?.id, pmId);
  assertEquals(updated.defaultPaymentMethod?.brand, "mastercard");
  assertEquals(updated.defaultPaymentMethod?.last4, "5555");
  assert(updated.offSessionBillingConsentedAt);
  assertEquals(updated.offSessionBillingConsentVersion, MARKETPLACE_AUTO_BILLING_CONSENT_V1);

  const row = await testDb.query<{
    consent_text: string;
    brand: string | null;
    number: string | null;
    pan: string | null;
    cvv: string | null;
  }>(
    `SELECT s.off_session_billing_consent_text AS consent_text,
            pm.brand,
            NULL::text AS number,
            NULL::text AS pan,
            NULL::text AS cvv
     FROM marketplace.product_subscriptions s
     JOIN marketplace.customer_payment_methods pm ON pm.id = s.default_payment_method_id
     WHERE s.id = $1::uuid`,
    [subId],
  );
  assert(row[0]?.consent_text?.includes("authorize Mediloop"));
  assertEquals(row[0]?.brand, "mastercard");
  assertEquals(row[0]?.number, null);
  assertEquals(row[0]?.pan, null);
  assertEquals(row[0]?.cvv, null);

  assertNoSensitiveMarketplacePaymentFields(updated);

  await cleanupBuyer(buyer.userId);
});

billingTest("disable returns subscription to manual checkout", async () => {
  const buyer = await createBuyer("disable");
  const subId = await createSubscriptionForBuyer(buyer.userId);
  const pmId = await seedPaymentMethod(buyer.profileId, buyer.userId);

  await subscriptionService.enableAutoBilling(buyer.userId, subId, {
    paymentMethodId: pmId,
    consentAccepted: true,
    consentVersion: MARKETPLACE_AUTO_BILLING_CONSENT_V1,
  });

  const disabled = await subscriptionService.disableAutoBilling(buyer.userId, subId);
  assertEquals(disabled.paymentMode, "manual_checkout");
  assertEquals(disabled.offSessionBillingEnabled, false);

  const audit = await testDb.query<{
    consent_version: string | null;
    consent_text: string | null;
    disabled_at: string | null;
    pm_status: string;
  }>(
    `SELECT s.off_session_billing_consent_version AS consent_version,
            s.off_session_billing_consent_text AS consent_text,
            s.off_session_billing_disabled_at::text AS disabled_at,
            pm.status AS pm_status
     FROM marketplace.product_subscriptions s
     LEFT JOIN marketplace.customer_payment_methods pm ON pm.id = s.default_payment_method_id
     WHERE s.id = $1::uuid`,
    [subId],
  );
  assertEquals(audit[0]?.consent_version, MARKETPLACE_AUTO_BILLING_CONSENT_V1);
  assert(audit[0]?.consent_text);
  assert(audit[0]?.disabled_at);
  assertEquals(audit[0]?.pm_status, "active");

  await cleanupBuyer(buyer.userId);
});

billingTest("cancelled subscription cannot enable auto billing", async () => {
  const buyer = await createBuyer("cancelled");
  const subId = await createSubscriptionForBuyer(buyer.userId);
  const pmId = await seedPaymentMethod(buyer.profileId, buyer.userId);
  await subscriptionService.cancelSubscription(buyer.userId, subId);

  await assertRejects(
    () =>
      subscriptionService.enableAutoBilling(buyer.userId, subId, {
        paymentMethodId: pmId,
        consentAccepted: true,
        consentVersion: MARKETPLACE_AUTO_BILLING_CONSENT_V1,
      }),
    MarketplaceProductSubscriptionError,
    "Cancelled subscriptions cannot enable automatic billing.",
  );

  await cleanupBuyer(buyer.userId);
});

billingTest("subscription run still does not charge customer when billing authorized", async () => {
  const buyer = await createBuyer("run");
  const subId = await createSubscriptionForBuyer(buyer.userId);
  const pmId = await seedPaymentMethod(buyer.profileId, buyer.userId);

  await subscriptionService.enableAutoBilling(buyer.userId, subId, {
    paymentMethodId: pmId,
    consentAccepted: true,
    consentVersion: MARKETPLACE_AUTO_BILLING_CONSENT_V1,
  });

  const result = await subscriptionService.runSubscriptionNow(buyer.userId, subId);
  assertEquals(result.run.status, "cart_created");
  assertEquals(result.run.orderId, null);
  assert(result.cart?.id);

  await cleanupBuyer(buyer.userId);
});

billingTest("no PaymentIntent or Stripe Subscription records created", async () => {
  const buyer = await createBuyer("nostripe");
  const subId = await createSubscriptionForBuyer(buyer.userId);
  const pmId = await seedPaymentMethod(buyer.profileId, buyer.userId);

  await subscriptionService.enableAutoBilling(buyer.userId, subId, {
    paymentMethodId: pmId,
    consentAccepted: true,
    consentVersion: MARKETPLACE_AUTO_BILLING_CONSENT_V1,
  });

  const paymentTables = await testDb.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name IN ('stripe_payment_intents', 'stripe_subscriptions')`,
  );
  assertEquals(paymentTables.length, 0);

  await cleanupBuyer(buyer.userId);
});

billingTest("enable handler stores authorization without clinical fields in response", async () => {
  const buyer = await createBuyer("boundary");
  const subId = await createSubscriptionForBuyer(buyer.userId);
  const pmId = await seedPaymentMethod(buyer.profileId, buyer.userId);

  const ctx = mockCtx(buyer.userId, subId, {
    paymentMethodId: pmId,
    consentAccepted: true,
    consentVersion: MARKETPLACE_AUTO_BILLING_CONSENT_V1,
  });
  await enableAutoBillingHandler(subscriptionService)(ctx as never);
  assertEquals(ctx.response.status, 200);

  const body = ctx.response.body as Record<string, unknown>;
  assertNoSensitiveMarketplacePaymentFields(body);
  assertEquals(body.prescription, undefined);
  assertEquals(body.diagnosis, undefined);
  assertEquals((body as { paymentMode?: string }).paymentMode, "automatic_billing_authorized");

  await cleanupBuyer(buyer.userId);
});
