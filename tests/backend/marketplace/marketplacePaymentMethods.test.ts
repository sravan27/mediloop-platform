/**
 * PR-22 — Marketplace saved payment methods tests (mock Stripe).
 */

import {
  assert,
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import {
  createSetupIntentHandler,
  confirmPaymentMethodHandler,
  listPaymentMethodsHandler,
  removePaymentMethodHandler,
  setDefaultPaymentMethodHandler,
} from "../../../backend/modules/marketplace/routes/marketplacePaymentMethods.ts";
import { MarketplacePaymentMethodRepository } from "../../../backend/modules/marketplace/repositories/marketplacePaymentMethodRepository.ts";
import {
  MarketplacePaymentMethodError,
  MarketplacePaymentMethodService,
  _resetMarketplacePaymentMethodServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplacePaymentMethodService.ts";
import { assertNoSensitiveMarketplacePaymentFields } from "../../../backend/modules/marketplace/services/marketplacePaymentMethodBoundary.ts";
import {
  _setMarketplacePaymentMethodStripeClientForTests,
  type MarketplacePaymentMethodStripeClient,
} from "../../../backend/modules/marketplace/services/marketplacePaymentMethodStripeClient.ts";
import { TestDb } from "../../utils/testDb.ts";

const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_138_marketplace_carts.sql",
  "migration_139_marketplace_orders.sql",
  "migration_151_marketplace_customer_payment_methods.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const pmTest = (
  name: string,
  fn: (t: Deno.TestContext) => void | Promise<void>,
) =>
  Deno.test({
    name,
    ignore: !hasDatabaseUrl,
    sanitizeResources: false,
    sanitizeOps: false,
  }, fn);

type MockStripeState = {
  customers: Map<string, { email: string; defaultPm: string | null }>;
  setupIntents: Map<string, {
    customerId: string;
    status: string;
    paymentMethodId: string | null;
    clientSecret: string;
  }>;
  paymentMethods: Map<string, {
    customerId: string | null;
    brand: string;
    last4: string;
    expMonth: number;
    expYear: number;
  }>;
  calls: string[];
};

function makeMockStripe(): { client: MarketplacePaymentMethodStripeClient; state: MockStripeState } {
  const state: MockStripeState = {
    customers: new Map(),
    setupIntents: new Map(),
    paymentMethods: new Map(),
    calls: [],
  };

  const client: MarketplacePaymentMethodStripeClient = {
    createCustomer(input) {
      state.calls.push("customers.create");
      const id = `cus_${crypto.randomUUID().slice(0, 8)}`;
      state.customers.set(id, { email: input.email, defaultPm: null });
      return Promise.resolve({ id });
    },
    createSetupIntent(customerId) {
      state.calls.push("setupIntents.create");
      const id = `seti_${crypto.randomUUID().slice(0, 8)}`;
      const clientSecret = `seti_secret_${id}`;
      state.setupIntents.set(id, {
        customerId,
        status: "requires_payment_method",
        paymentMethodId: null,
        clientSecret,
      });
      return Promise.resolve({
        id,
        clientSecret,
        customerId,
        status: "requires_payment_method",
        paymentMethodId: null,
      });
    },
    retrieveSetupIntent(setupIntentId) {
      state.calls.push("setupIntents.retrieve");
      const row = state.setupIntents.get(setupIntentId);
      if (!row) throw new Error("Setup intent not found");
      return Promise.resolve({
        id: setupIntentId,
        clientSecret: row.clientSecret,
        customerId: row.customerId,
        status: row.status,
        paymentMethodId: row.paymentMethodId,
      });
    },
    retrievePaymentMethod(paymentMethodId) {
      state.calls.push("paymentMethods.retrieve");
      const row = state.paymentMethods.get(paymentMethodId);
      if (!row) throw new Error("Payment method not found");
      return Promise.resolve({
        id: paymentMethodId,
        type: "card",
        customerId: row.customerId,
        card: {
          brand: row.brand,
          last4: row.last4,
          expMonth: row.expMonth,
          expYear: row.expYear,
        },
      });
    },
    attachPaymentMethod(paymentMethodId, customerId) {
      state.calls.push("paymentMethods.attach");
      const row = state.paymentMethods.get(paymentMethodId);
      if (row) row.customerId = customerId;
      return Promise.resolve();
    },
    detachPaymentMethod(paymentMethodId) {
      state.calls.push("paymentMethods.detach");
      const row = state.paymentMethods.get(paymentMethodId);
      if (row) row.customerId = null;
      return Promise.resolve();
    },
    setCustomerDefaultPaymentMethod(customerId, paymentMethodId) {
      state.calls.push("customers.update.default_pm");
      const customer = state.customers.get(customerId);
      if (customer) customer.defaultPm = paymentMethodId;
      return Promise.resolve();
    },
  };

  return { client, state };
}

function fabricateCtx(
  user?: { id: string } | null,
  params: Record<string, string> = {},
  body: Record<string, unknown> = {},
) {
  const captured: { status: number; body: unknown; type?: string } = {
    status: 0,
    body: null,
  };
  const ctx = {
    state: { user: user === null ? undefined : user },
    params,
    request: {
      body: () => ({ value: Promise.resolve(body) }),
    },
    response: {
      get status() { return captured.status; },
      set status(v: number) { captured.status = v; },
      get body() { return captured.body; },
      set body(v: unknown) { captured.body = v; },
      get type() { return captured.type; },
      set type(v: string | undefined) { captured.type = v; },
    },
  };
  return { ctx, captured };
}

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
    if (name.includes("151")) {
      if (!(await tableExists("marketplace", "customer_payment_methods"))) {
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

async function createBuyer(label: string): Promise<{ userId: string; profileId: string }> {
  const email = `pm-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword("PmTest!@#456");

  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, $3, 'patient', r.id, true, true
     FROM public.roles r WHERE r.name = 'patient' LIMIT 1
     RETURNING id::text AS id`,
    [email, hash, `PM Buyer ${label}`],
  );
  const userId = users[0].id;

  const profiles = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.customer_profiles (user_id, profile_origin, display_name)
     VALUES ($1::uuid, 'public_signup', $2)
     RETURNING id::text AS id`,
    [userId, `PM Buyer ${label}`],
  );

  return { userId, profileId: profiles[0].id };
}

function serviceWithMock(mock: ReturnType<typeof makeMockStripe>) {
  Deno.env.set("STRIPE_SECRET_KEY", "sk_test_mock");
  _setMarketplacePaymentMethodStripeClientForTests(mock.client);
  _resetMarketplacePaymentMethodServiceForTests();
  return new MarketplacePaymentMethodService(
    new MarketplacePaymentMethodRepository(),
    mock.client,
  );
}

pmTest("Marketplace payment methods - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  _resetMarketplacePaymentMethodServiceForTests();
  _setMarketplacePaymentMethodStripeClientForTests(null);
});

pmTest("setup intent requires session", async () => {
  const mock = makeMockStripe();
  const service = serviceWithMock(mock);
  const { ctx, captured } = fabricateCtx(null);
  await createSetupIntentHandler(service)(ctx as never);
  assertEquals(captured.status, 401);
});

pmTest("setup intent creates and reuses Stripe customer", async () => {
  const mock = makeMockStripe();
  const service = serviceWithMock(mock);
  const buyer = await createBuyer("setup");

  const first = await service.createSetupIntent(buyer.userId);
  assert(first.clientSecret.startsWith("seti_secret_"));
  assert(first.stripeCustomerId.startsWith("cus_"));

  const profileStripe = await testDb.query<{ stripe_customer_id: string }>(
    `SELECT stripe_customer_id FROM marketplace.customer_profiles WHERE id = $1::uuid`,
    [buyer.profileId],
  );
  assertEquals(profileStripe[0].stripe_customer_id, first.stripeCustomerId);

  const second = await service.createSetupIntent(buyer.userId);
  assertEquals(second.stripeCustomerId, first.stripeCustomerId);
  assertEquals(mock.state.calls.filter((c) => c === "customers.create").length, 1);
});

pmTest("confirm rejects setup intent not owned by customer", async () => {
  const mock = makeMockStripe();
  const service = serviceWithMock(mock);
  const buyerA = await createBuyer("A");
  const buyerB = await createBuyer("B");

  const setupA = await service.createSetupIntent(buyerA.userId);
  const pmId = `pm_${crypto.randomUUID().slice(0, 8)}`;
  mock.state.paymentMethods.set(pmId, {
    customerId: setupA.stripeCustomerId,
    brand: "visa",
    last4: "4242",
    expMonth: 4,
    expYear: 2028,
  });
  const setupIntentId = setupA.clientSecret.replace("seti_secret_", "");
  mock.state.setupIntents.set(setupIntentId, {
    customerId: setupA.stripeCustomerId,
    status: "succeeded",
    paymentMethodId: pmId,
    clientSecret: setupA.clientSecret,
  });

  await assertRejects(
    () => service.confirmSetupIntent(buyerB.userId, setupIntentId),
    MarketplacePaymentMethodError,
    "Setup intent does not belong to this marketplace customer.",
  );
});

pmTest("confirm stores safe card metadata only", async () => {
  const mock = makeMockStripe();
  const service = serviceWithMock(mock);
  const buyer = await createBuyer("confirm");

  const setup = await service.createSetupIntent(buyer.userId);
  const pmId = `pm_${crypto.randomUUID().slice(0, 8)}`;
  mock.state.paymentMethods.set(pmId, {
    customerId: null,
    brand: "visa",
    last4: "4242",
    expMonth: 4,
    expYear: 2028,
  });
  const setupIntentId = setup.clientSecret.replace("seti_secret_", "");
  mock.state.setupIntents.set(setupIntentId, {
    customerId: setup.stripeCustomerId,
    status: "succeeded",
    paymentMethodId: pmId,
    clientSecret: setup.clientSecret,
  });

  const methods = await service.confirmSetupIntent(buyer.userId, setupIntentId);
  assertEquals(methods.length, 1);
  assertEquals(methods[0].brand, "visa");
  assertEquals(methods[0].last4, "4242");
  assertNoSensitiveMarketplacePaymentFields({ paymentMethods: methods });

  const dbRow = await testDb.query<Record<string, unknown>>(
    `SELECT brand, last4, exp_month, exp_year, stripe_payment_method_id
     FROM marketplace.customer_payment_methods
     WHERE customer_profile_id = $1::uuid`,
    [buyer.profileId],
  );
  assertEquals(dbRow[0].brand, "visa");
  assertEquals(dbRow[0].last4, "4242");
  assertEquals(dbRow[0].exp_month, 4);
  assertEquals(dbRow[0].exp_year, 2028);
  assertEquals(typeof dbRow[0].stripe_payment_method_id, "string");
  const serialized = JSON.stringify(dbRow[0]);
  assert(!serialized.includes("cvc"));
  assert(!serialized.includes("pan"));
});

pmTest("first payment method becomes default", async () => {
  const mock = makeMockStripe();
  const service = serviceWithMock(mock);
  const buyer = await createBuyer("default-first");

  const setup = await service.createSetupIntent(buyer.userId);
  const pmId = `pm_${crypto.randomUUID().slice(0, 8)}`;
  mock.state.paymentMethods.set(pmId, {
    customerId: null,
    brand: "mastercard",
    last4: "4444",
    expMonth: 8,
    expYear: 2029,
  });
  const setupIntentId = setup.clientSecret.replace("seti_secret_", "");
  mock.state.setupIntents.set(setupIntentId, {
    customerId: setup.stripeCustomerId,
    status: "succeeded",
    paymentMethodId: pmId,
    clientSecret: setup.clientSecret,
  });

  const methods = await service.confirmSetupIntent(buyer.userId, setupIntentId);
  assertEquals(methods[0].isDefault, true);
});

pmTest("customer can list own payment methods", async () => {
  const mock = makeMockStripe();
  const service = serviceWithMock(mock);
  const buyer = await createBuyer("list");
  const setup = await service.createSetupIntent(buyer.userId);
  const pmId = `pm_${crypto.randomUUID().slice(0, 8)}`;
  mock.state.paymentMethods.set(pmId, {
    customerId: null,
    brand: "visa",
    last4: "1111",
    expMonth: 1,
    expYear: 2027,
  });
  const setupIntentId = setup.clientSecret.replace("seti_secret_", "");
  mock.state.setupIntents.set(setupIntentId, {
    customerId: setup.stripeCustomerId,
    status: "succeeded",
    paymentMethodId: pmId,
    clientSecret: setup.clientSecret,
  });
  await service.confirmSetupIntent(buyer.userId, setupIntentId);

  const { ctx, captured } = fabricateCtx({ id: buyer.userId });
  await listPaymentMethodsHandler(service)(ctx as never);
  assertEquals(captured.status, 200);
  assertNoSensitiveMarketplacePaymentFields(captured.body);
});

pmTest("customer cannot access another customer payment method", async () => {
  const mock = makeMockStripe();
  const service = serviceWithMock(mock);
  const buyerA = await createBuyer("owner");
  const buyerB = await createBuyer("other");

  const setup = await service.createSetupIntent(buyerA.userId);
  const pmId = `pm_${crypto.randomUUID().slice(0, 8)}`;
  mock.state.paymentMethods.set(pmId, {
    customerId: null,
    brand: "visa",
    last4: "2222",
    expMonth: 2,
    expYear: 2027,
  });
  const setupIntentId = setup.clientSecret.replace("seti_secret_", "");
  mock.state.setupIntents.set(setupIntentId, {
    customerId: setup.stripeCustomerId,
    status: "succeeded",
    paymentMethodId: pmId,
    clientSecret: setup.clientSecret,
  });
  const methods = await service.confirmSetupIntent(buyerA.userId, setupIntentId);
  const paymentMethodId = methods[0].id;

  await assertRejects(
    () => service.setDefault(buyerB.userId, paymentMethodId),
    MarketplacePaymentMethodError,
    "Payment method not found.",
  );
  await assertRejects(
    () => service.remove(buyerB.userId, paymentMethodId),
    MarketplacePaymentMethodError,
    "Payment method not found.",
  );
});

pmTest("customer can set default payment method", async () => {
  const mock = makeMockStripe();
  const service = serviceWithMock(mock);
  const buyer = await createBuyer("set-default");

  async function addCard(last4: string) {
    const setup = await service.createSetupIntent(buyer.userId);
    const pmId = `pm_${last4}_${crypto.randomUUID().slice(0, 4)}`;
    mock.state.paymentMethods.set(pmId, {
      customerId: null,
      brand: "visa",
      last4,
      expMonth: 3,
      expYear: 2030,
    });
    const setupIntentId = setup.clientSecret.replace("seti_secret_", "");
    mock.state.setupIntents.set(setupIntentId, {
      customerId: setup.stripeCustomerId,
      status: "succeeded",
      paymentMethodId: pmId,
      clientSecret: setup.clientSecret,
    });
    return service.confirmSetupIntent(buyer.userId, setupIntentId);
  }

  const first = await addCard("1010");
  const second = await addCard("2020");
  const target = second.find((m) => m.last4 === "2020")!;
  const updated = await service.setDefault(buyer.userId, target.id);
  assertEquals(updated.isDefault, true);
});

pmTest("removed method cannot be default", async () => {
  const mock = makeMockStripe();
  const service = serviceWithMock(mock);
  const buyer = await createBuyer("removed-default");

  const setup = await service.createSetupIntent(buyer.userId);
  const pmId = `pm_${crypto.randomUUID().slice(0, 8)}`;
  mock.state.paymentMethods.set(pmId, {
    customerId: null,
    brand: "visa",
    last4: "3030",
    expMonth: 3,
    expYear: 2030,
  });
  const setupIntentId = setup.clientSecret.replace("seti_secret_", "");
  mock.state.setupIntents.set(setupIntentId, {
    customerId: setup.stripeCustomerId,
    status: "succeeded",
    paymentMethodId: pmId,
    clientSecret: setup.clientSecret,
  });
  const methods = await service.confirmSetupIntent(buyer.userId, setupIntentId);
  await service.remove(buyer.userId, methods[0].id);

  await assertRejects(
    () => service.setDefault(buyer.userId, methods[0].id),
    MarketplacePaymentMethodError,
    "Payment method not found.",
  );
});

pmTest("customer can remove payment method", async () => {
  const mock = makeMockStripe();
  const service = serviceWithMock(mock);
  const buyer = await createBuyer("remove");
  const setup = await service.createSetupIntent(buyer.userId);
  const pmId = `pm_${crypto.randomUUID().slice(0, 8)}`;
  mock.state.paymentMethods.set(pmId, {
    customerId: null,
    brand: "visa",
    last4: "5050",
    expMonth: 5,
    expYear: 2030,
  });
  const setupIntentId = setup.clientSecret.replace("seti_secret_", "");
  mock.state.setupIntents.set(setupIntentId, {
    customerId: setup.stripeCustomerId,
    status: "succeeded",
    paymentMethodId: pmId,
    clientSecret: setup.clientSecret,
  });
  const methods = await service.confirmSetupIntent(buyer.userId, setupIntentId);

  const { ctx, captured } = fabricateCtx(
    { id: buyer.userId },
    { paymentMethodId: methods[0].id },
  );
  await removePaymentMethodHandler(service)(ctx as never);
  assertEquals(captured.status, 200);

  const rows = await testDb.query<{ status: string }>(
    `SELECT status FROM marketplace.customer_payment_methods WHERE id = $1::uuid`,
    [methods[0].id],
  );
  assertEquals(rows[0].status, "removed");
});

pmTest("removing default selects another active method if available", async () => {
  const mock = makeMockStripe();
  const service = serviceWithMock(mock);
  const buyer = await createBuyer("redefault");

  async function addCard(last4: string) {
    const setup = await service.createSetupIntent(buyer.userId);
    const pmId = `pm_${last4}_${crypto.randomUUID().slice(0, 4)}`;
    mock.state.paymentMethods.set(pmId, {
      customerId: null,
      brand: "visa",
      last4,
      expMonth: 6,
      expYear: 2031,
    });
    const setupIntentId = setup.clientSecret.replace("seti_secret_", "");
    mock.state.setupIntents.set(setupIntentId, {
      customerId: setup.stripeCustomerId,
      status: "succeeded",
      paymentMethodId: pmId,
      clientSecret: setup.clientSecret,
    });
    return service.confirmSetupIntent(buyer.userId, setupIntentId);
  }

  const first = await addCard("6060");
  await addCard("7070");
  const defaultId = first[0].id;
  await service.remove(buyer.userId, defaultId);

  const remaining = await service.list(buyer.userId);
  assertEquals(remaining.length, 1);
  assertEquals(remaining[0].isDefault, true);
});

pmTest("raw card data is never stored", async () => {
  const mock = makeMockStripe();
  const service = serviceWithMock(mock);
  const buyer = await createBuyer("raw");
  const setup = await service.createSetupIntent(buyer.userId);
  const pmId = `pm_${crypto.randomUUID().slice(0, 8)}`;
  mock.state.paymentMethods.set(pmId, {
    customerId: null,
    brand: "visa",
    last4: "8080",
    expMonth: 8,
    expYear: 2031,
  });
  const setupIntentId = setup.clientSecret.replace("seti_secret_", "");
  mock.state.setupIntents.set(setupIntentId, {
    customerId: setup.stripeCustomerId,
    status: "succeeded",
    paymentMethodId: pmId,
    clientSecret: setup.clientSecret,
  });
  await service.confirmSetupIntent(buyer.userId, setupIntentId);

  const columns = await testDb.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'marketplace' AND table_name = 'customer_payment_methods'`,
  );
  const names = columns.map((c) => c.column_name.toLowerCase());
  assert(!names.some((n) => n.includes("pan") || n.includes("cvc") || n.includes("cvv")));
});

pmTest("no automatic charges are created", async () => {
  const mock = makeMockStripe();
  const service = serviceWithMock(mock);
  const buyer = await createBuyer("no-charge");
  const setup = await service.createSetupIntent(buyer.userId);
  const pmId = `pm_${crypto.randomUUID().slice(0, 8)}`;
  mock.state.paymentMethods.set(pmId, {
    customerId: null,
    brand: "visa",
    last4: "9090",
    expMonth: 9,
    expYear: 2031,
  });
  const setupIntentId = setup.clientSecret.replace("seti_secret_", "");
  mock.state.setupIntents.set(setupIntentId, {
    customerId: setup.stripeCustomerId,
    status: "succeeded",
    paymentMethodId: pmId,
    clientSecret: setup.clientSecret,
  });
  await service.confirmSetupIntent(buyer.userId, setupIntentId);
  await service.setDefault(buyer.userId, (await service.list(buyer.userId))[0].id);

  const chargeLikeCalls = mock.state.calls.filter((call) =>
    call.includes("paymentIntents.create") ||
    call.includes("charges.create") ||
    call.includes("subscriptions.create")
  );
  assertEquals(chargeLikeCalls.length, 0);
});
