/**
 * PR-9 — Marketplace Stripe webhook paid lifecycle (integration + helpers).
 */

import {
  assert,
  assertEquals,
  assertExists,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import {
  extractMarketplaceOrderId,
  MarketplacePaymentWebhookService,
  _resetMarketplacePaymentWebhookServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplacePaymentWebhookService.ts";
import type { PaymentWebhookInput } from "../../../backend/modules/prescriptions/types/index.ts";
import { TestDb } from "../../utils/testDb.ts";

const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_057_domain_event_outbox.sql",
  "migration_081_stripe_webhook_events.sql",
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_139_marketplace_orders.sql",
  "migration_140_marketplace_order_payment.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const webhookTest = (
  name: string,
  fn: (t: Deno.TestContext) => void | Promise<void>,
) =>
  Deno.test({
    name,
    ignore: !hasDatabaseUrl,
    sanitizeResources: false,
    sanitizeOps: false,
  }, fn);

const ORDER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SESSION_ID = "cs_test_marketplace_webhook";
const PI_ID = "pi_test_marketplace_webhook";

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
    if (name.includes("057")) {
      if (!(await tableExists("public", "domain_event_outbox"))) {
        await testDb.query(await Deno.readTextFile(path));
      }
      continue;
    }
    if (name.includes("081")) {
      if (!(await tableExists("public", "stripe_webhook_events"))) {
        await testDb.query(await Deno.readTextFile(path));
      }
      continue;
    }
    if (name.includes("135")) {
      if (!(await tableExists("marketplace", "customer_profiles"))) {
        await testDb.query(await Deno.readTextFile(path));
      }
      continue;
    }
    if (name.includes("136")) {
      const roles = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM public.roles WHERE name = 'marketplace_customer'
         ) AS ok`,
      );
      if (!roles[0]?.ok) await testDb.query(await Deno.readTextFile(path));
      continue;
    }
    if (name.includes("139")) {
      if (!(await tableExists("marketplace", "orders"))) {
        await testDb.query(await Deno.readTextFile(path));
      }
      continue;
    }
    if (name.includes("140")) {
      const cols = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.columns
           WHERE table_schema = 'marketplace' AND table_name = 'orders'
             AND column_name = 'stripe_checkout_session_id'
         ) AS ok`,
      );
      if (!cols[0]?.ok) await testDb.query(await Deno.readTextFile(path));
    }
  }
}

function checkoutCompletedInput(
  overrides: Partial<PaymentWebhookInput> & {
    eventId: string;
    orderId: string;
    sessionId?: string;
    amountTotal?: number;
    currency?: string;
    paymentIntentId?: string;
  },
): PaymentWebhookInput {
  const sessionId = overrides.sessionId ?? SESSION_ID;
  const amountTotal = overrides.amountTotal ?? 1999;
  const currency = overrides.currency ?? "eur";
  return {
    eventId: overrides.eventId,
    eventType: overrides.eventType ?? "checkout.session.completed",
    rawEvent: overrides.rawEvent ?? { id: overrides.eventId },
    object: overrides.object ?? {
      id: sessionId,
      payment_intent: overrides.paymentIntentId ?? PI_ID,
      amount_total: amountTotal,
      currency,
      metadata: { marketplace_order_id: overrides.orderId },
    },
  };
}

async function seedMarketplaceOrder(opts: {
  orderId?: string;
  totalAmount?: number;
  currency?: string;
  status?: string;
  paymentStatus?: string;
  stripeSessionId?: string | null;
  paymentProvider?: string | null;
  paidAt?: string | null;
} = {}): Promise<{ orderId: string; userId: string; profileId: string }> {
  const orderId = opts.orderId ?? crypto.randomUUID();
  const email = `webhook-user-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword("WebhookTest!@#456");

  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, 'Webhook Shopper', 'patient', r.id, true, true
     FROM public.roles r WHERE r.name = 'patient' LIMIT 1
     RETURNING id::text AS id`,
    [email, hash],
  );
  const userId = users[0].id;

  const profiles = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.customer_profiles (user_id, profile_origin, display_name)
     VALUES ($1::uuid, 'public_signup', 'Webhook Shopper')
     RETURNING id::text AS id`,
    [userId],
  );
  const profileId = profiles[0].id;

  await testDb.execute(
    `INSERT INTO marketplace.orders (
       id, customer_profile_id, buyer_user_id, status, currency,
       subtotal_amount, total_amount, payment_status,
       payment_provider, stripe_checkout_session_id, paid_at
     ) VALUES (
       $1::uuid, $2::uuid, $3::uuid, $4, $5,
       $6, $6, $7,
       $8, $9, $10::timestamptz
     )`,
    [
      orderId,
      profileId,
      userId,
      opts.status ?? "awaiting_payment",
      opts.currency ?? "EUR",
      opts.totalAmount ?? 1999,
      opts.paymentStatus ?? "pending",
      opts.paymentProvider ?? "stripe",
      opts.stripeSessionId === undefined ? SESSION_ID : opts.stripeSessionId,
      opts.paidAt ?? null,
    ],
  );

  return { orderId, userId, profileId };
}

async function cleanupOrder(orderId: string, userId: string): Promise<void> {
  await testDb.execute(`DELETE FROM domain_event_outbox WHERE aggregate_id = $1::uuid`, [
    orderId,
  ]);
  await testDb.execute(`DELETE FROM marketplace.orders WHERE id = $1::uuid`, [orderId]);
  await testDb.execute(
    `DELETE FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
    [userId],
  );
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
}

async function countOutboxPaid(orderId: string): Promise<number> {
  const rows = await testDb.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM domain_event_outbox
     WHERE event_type = 'marketplace_order.paid' AND aggregate_id = $1::uuid`,
    [orderId],
  );
  return rows[0]?.n ?? 0;
}

async function loadOrder(orderId: string) {
  const rows = await testDb.query<Record<string, unknown>>(
    `SELECT status, payment_status, paid_at::text, stripe_payment_intent_id,
            payment_reference, total_amount, currency
     FROM marketplace.orders WHERE id = $1::uuid`,
    [orderId],
  );
  return rows[0] ?? null;
}

Deno.test({
  sanitizeResources: false,
  sanitizeOps: false,
  name: "extractMarketplaceOrderId — reads marketplace_order_id metadata",
  fn() {
    const input = checkoutCompletedInput({
      eventId: "evt_meta",
      orderId: ORDER_ID,
    });
    assertStrictEquals(extractMarketplaceOrderId(input), ORDER_ID);
  },
});

Deno.test({
  sanitizeResources: false,
  sanitizeOps: false,
  name: "extractMarketplaceOrderId — missing metadata -> null",
  fn() {
    const input: PaymentWebhookInput = {
      eventId: "evt_none",
      eventType: "checkout.session.completed",
      rawEvent: {},
      object: { id: SESSION_ID, amount_total: 100, currency: "eur" },
    };
    assertEquals(extractMarketplaceOrderId(input), null);
  },
});

webhookTest("Marketplace payment webhook - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  _resetMarketplacePaymentWebhookServiceForTests();
});

webhookTest("checkout.session.completed marks marketplace order paid", async () => {
  const service = new MarketplacePaymentWebhookService();
  const { orderId, userId } = await seedMarketplaceOrder();

  const outcome = await service.handleEvent(
    checkoutCompletedInput({
      eventId: `evt_paid_1_${crypto.randomUUID()}`,
      orderId,
    }),
  );

  assertEquals(outcome.outcome, "processed");
  if (outcome.outcome === "processed") {
    assertEquals(outcome.transition, "marked_paid");
  }

  const order = await loadOrder(orderId);
  assertExists(order);
  assertEquals(order.status, "paid");
  assertEquals(order.payment_status, "paid");
  assertExists(order.paid_at);
  assertEquals(order.stripe_payment_intent_id, PI_ID);
  assertEquals(order.payment_reference, SESSION_ID);

  const outboxCount = await countOutboxPaid(orderId);
  assertEquals(outboxCount, 1);

  const outbox = await testDb.query<{ payload: Record<string, unknown> }>(
    `SELECT payload FROM domain_event_outbox
     WHERE event_type = 'marketplace_order.paid' AND aggregate_id = $1::uuid`,
    [orderId],
  );
  const payload = outbox[0]?.payload ?? {};
  assertEquals(Object.keys(payload).sort(), [
    "buyer_user_id",
    "currency",
    "customer_profile_id",
    "order_id",
    "paid_at",
    "total_amount",
  ].sort());
  assertEquals(payload.order_id, orderId);
  assertEquals(payload.total_amount, 1999);
  assertEquals(payload.currency, "EUR");
  assert(!("prescription" in payload));
  assert(!("patient" in payload));

  await cleanupOrder(orderId, userId);
});

webhookTest("duplicate webhook event_id is idempotent", async () => {
  const service = new MarketplacePaymentWebhookService();
  const { orderId, userId } = await seedMarketplaceOrder();
  const eventId = `evt_dup_ledger_${crypto.randomUUID()}`;
  const input = checkoutCompletedInput({ eventId, orderId });

  const first = await service.handleEvent(input);
  assertEquals(first.outcome, "processed");

  const second = await service.handleEvent(input);
  assertEquals(second.outcome, "duplicate");

  assertEquals(await countOutboxPaid(orderId), 1);

  await cleanupOrder(orderId, userId);
});

webhookTest("missing marketplace_order_id metadata fails", async () => {
  const service = new MarketplacePaymentWebhookService();
  const { orderId, userId } = await seedMarketplaceOrder();

  const outcome = await service.handleEvent({
    eventId: `evt_missing_meta_${crypto.randomUUID()}`,
    eventType: "checkout.session.completed",
    rawEvent: {},
    object: {
      id: SESSION_ID,
      amount_total: 1999,
      currency: "eur",
      metadata: {},
    },
  });

  assertEquals(outcome.outcome, "failed");
  if (outcome.outcome === "failed") {
    assertEquals(outcome.error, "missing_marketplace_order_id_metadata");
  }

  const order = await loadOrder(orderId);
  assertEquals(order?.status, "awaiting_payment");
  assertEquals(await countOutboxPaid(orderId), 0);

  await cleanupOrder(orderId, userId);
});

webhookTest("unknown marketplace order fails", async () => {
  const service = new MarketplacePaymentWebhookService();
  const unknownId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const eventId = `evt_unknown_order_${crypto.randomUUID()}`;

  const outcome = await service.handleEvent(
    checkoutCompletedInput({ eventId, orderId: unknownId }),
  );

  assertEquals(outcome.outcome, "failed");
  if (outcome.outcome === "failed") {
    assertEquals(outcome.error, "marketplace_order_not_found");
  }
});

webhookTest("checkout session id mismatch does not mark paid", async () => {
  const service = new MarketplacePaymentWebhookService();
  const { orderId, userId } = await seedMarketplaceOrder({
    stripeSessionId: "cs_stored_other",
  });

  const outcome = await service.handleEvent(
    checkoutCompletedInput({
      eventId: `evt_session_mismatch_${crypto.randomUUID()}`,
      orderId,
      sessionId: "cs_webhook_wrong",
    }),
  );

  assertEquals(outcome.outcome, "failed");
  if (outcome.outcome === "failed") {
    assertEquals(outcome.error, "checkout_session_id_mismatch");
  }

  const order = await loadOrder(orderId);
  assertEquals(order?.status, "awaiting_payment");
  assertEquals(await countOutboxPaid(orderId), 0);

  await cleanupOrder(orderId, userId);
});

webhookTest("amount mismatch does not mark paid", async () => {
  const service = new MarketplacePaymentWebhookService();
  const { orderId, userId } = await seedMarketplaceOrder({ totalAmount: 1999 });

  const outcome = await service.handleEvent(
    checkoutCompletedInput({
      eventId: `evt_amount_bad_${crypto.randomUUID()}`,
      orderId,
      amountTotal: 1500,
    }),
  );

  assertEquals(outcome.outcome, "failed");
  if (outcome.outcome === "failed") {
    assertEquals(outcome.error, "payment_amount_mismatch");
  }

  await cleanupOrder(orderId, userId);
});

webhookTest("currency mismatch does not mark paid", async () => {
  const service = new MarketplacePaymentWebhookService();
  const { orderId, userId } = await seedMarketplaceOrder({ currency: "EUR" });

  const outcome = await service.handleEvent(
    checkoutCompletedInput({
      eventId: `evt_currency_bad_${crypto.randomUUID()}`,
      orderId,
      currency: "usd",
    }),
  );

  assertEquals(outcome.outcome, "failed");
  if (outcome.outcome === "failed") {
    assertEquals(outcome.error, "payment_currency_mismatch");
  }

  await cleanupOrder(orderId, userId);
});

webhookTest("already-paid order receives duplicate confirmation as no-op", async () => {
  const service = new MarketplacePaymentWebhookService();
  const { orderId, userId } = await seedMarketplaceOrder({
    status: "paid",
    paymentStatus: "paid",
    paidAt: "2026-06-01T12:00:00.000Z",
  });

  const outcome = await service.handleEvent(
    checkoutCompletedInput({
      eventId: `evt_already_paid_${crypto.randomUUID()}`,
      orderId,
    }),
  );

  assertEquals(outcome.outcome, "processed");
  if (outcome.outcome === "processed") {
    assertEquals(outcome.transition, "no_op");
  }
  assertEquals(await countOutboxPaid(orderId), 0);

  await cleanupOrder(orderId, userId);
});

webhookTest("cancelled order is not marked paid", async () => {
  const service = new MarketplacePaymentWebhookService();
  const { orderId, userId } = await seedMarketplaceOrder({ status: "cancelled" });

  const outcome = await service.handleEvent(
    checkoutCompletedInput({
      eventId: `evt_cancelled_${crypto.randomUUID()}`,
      orderId,
    }),
  );

  assertEquals(outcome.outcome, "failed");
  if (outcome.outcome === "failed") {
    assert(outcome.error.includes("order_not_payable"));
  }

  await cleanupOrder(orderId, userId);
});

webhookTest("payment_intent.succeeded fallback marks order paid", async () => {
  const service = new MarketplacePaymentWebhookService();
  const { orderId, userId } = await seedMarketplaceOrder();

  const outcome = await service.handleEvent({
    eventId: `evt_pi_ok_${crypto.randomUUID()}`,
    eventType: "payment_intent.succeeded",
    rawEvent: { id: "evt_pi_ok" },
    object: {
      id: PI_ID,
      amount: 1999,
      currency: "eur",
      metadata: { marketplace_order_id: orderId },
    },
  });

  assertEquals(outcome.outcome, "processed");
  const order = await loadOrder(orderId);
  assertEquals(order?.status, "paid");
  assertEquals(await countOutboxPaid(orderId), 1);

  await cleanupOrder(orderId, userId);
});
