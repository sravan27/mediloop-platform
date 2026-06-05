/**
 * PR-10 — Marketplace seller fulfilment (integration + service tests).
 */

import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import { MarketplaceCheckoutService } from "../../../backend/modules/marketplace/services/marketplaceCheckoutService.ts";
import { ensureSellerFulfilmentsForPaidOrder } from "../../../backend/modules/marketplace/services/marketplaceSellerFulfilmentCreationService.ts";
import {
  MarketplaceSellerFulfilmentService,
  _resetMarketplaceSellerFulfilmentServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplaceSellerFulfilmentService.ts";
import { MarketplacePaymentWebhookService } from "../../../backend/modules/marketplace/services/marketplacePaymentWebhookService.ts";
import type { MarketplaceSellerActor } from "../../../backend/modules/marketplace/types/sellerFulfilment.ts";
import { TestDb } from "../../utils/testDb.ts";

const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_057_domain_event_outbox.sql",
  "migration_081_stripe_webhook_events.sql",
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_139_marketplace_orders.sql",
  "migration_140_marketplace_order_payment.sql",
  "migration_141_marketplace_seller_fulfilments.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();
const fulfilmentService = new MarketplaceSellerFulfilmentService();
const checkoutService = new MarketplaceCheckoutService();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const fulfilmentTest = (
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
    if (name.includes("141")) {
      if (!(await tableExists("marketplace", "seller_fulfilments"))) {
        await testDb.query(sql);
      }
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
    if (name.includes("138")) continue;
    if (name.includes("137")) continue;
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
    if (name.includes("081")) {
      if (!(await tableExists("public", "stripe_webhook_events"))) {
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

type SeedLine = { sellerTenantId: string; quantity?: number; title?: string };

async function seedPaidOrder(lines: SeedLine[]): Promise<{
  orderId: string;
  userId: string;
  profileId: string;
  sellerTenantIds: string[];
}> {
  const buyer = await createBuyer();
  const subtotal = lines.reduce((sum, line) => sum + (line.quantity ?? 1) * 1999, 0);

  const orderRows = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.orders (
       customer_profile_id, buyer_user_id, status, currency,
       subtotal_amount, total_amount, payment_status, paid_at
     ) VALUES ($1::uuid, $2::uuid, 'paid', 'EUR', $3, $3, 'paid', now())
     RETURNING id::text AS id`,
    [buyer.profileId, buyer.userId, subtotal],
  );
  const orderId = orderRows[0].id;

  for (const line of lines) {
    await testDb.execute(
      `INSERT INTO marketplace.order_items (
         order_id, listing_id, seller_tenant_id, quantity,
         unit_price_amount, line_total_amount, currency, metadata
       ) VALUES (
         $1::uuid, gen_random_uuid(), $2::uuid, $3,
         1999, $4, 'EUR', $5::jsonb
       )`,
      [
        orderId,
        line.sellerTenantId,
        line.quantity ?? 1,
        1999 * (line.quantity ?? 1),
        JSON.stringify({ publicTitle: line.title ?? "Test product" }),
      ],
    );
  }

  return {
    orderId,
    userId: buyer.userId,
    profileId: buyer.profileId,
    sellerTenantIds: [...new Set(lines.map((l) => l.sellerTenantId))],
  };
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

async function countFulfilments(orderId: string): Promise<number> {
  const rows = await testDb.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM marketplace.seller_fulfilments WHERE order_id = $1::uuid`,
    [orderId],
  );
  return rows[0]?.n ?? 0;
}

async function cleanupOrder(orderId: string, userId: string): Promise<void> {
  await testDb.execute(
    `DELETE FROM marketplace.seller_fulfilment_items
     WHERE seller_fulfilment_id IN (
       SELECT id FROM marketplace.seller_fulfilments WHERE order_id = $1::uuid
     )`,
    [orderId],
  );
  await testDb.execute(
    `DELETE FROM marketplace.seller_fulfilments WHERE order_id = $1::uuid`,
    [orderId],
  );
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

fulfilmentTest("Marketplace seller fulfilment - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  _resetMarketplaceSellerFulfilmentServiceForTests();
});

fulfilmentTest("paid order creates one fulfilment per seller tenant", async () => {
  const sellerA = await createPharmacyTenant("Seller A");
  const sellerB = await createPharmacyTenant("Seller B");
  const { orderId, userId } = await seedPaidOrder([
    { sellerTenantId: sellerA, quantity: 2 },
    { sellerTenantId: sellerB, quantity: 1 },
  ]);

  await ensureSellerFulfilmentsForPaidOrder(orderId);

  assertEquals(await countFulfilments(orderId), 2);

  await cleanupOrder(orderId, userId);
});

fulfilmentTest("multiple items from same seller group into one fulfilment", async () => {
  const sellerA = await createPharmacyTenant("Seller Group");
  const { orderId, userId } = await seedPaidOrder([
    { sellerTenantId: sellerA, quantity: 1, title: "Item 1" },
    { sellerTenantId: sellerA, quantity: 3, title: "Item 2" },
  ]);

  await ensureSellerFulfilmentsForPaidOrder(orderId);

  assertEquals(await countFulfilments(orderId), 1);

  const items = await testDb.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n
     FROM marketplace.seller_fulfilment_items fi
     JOIN marketplace.seller_fulfilments sf ON sf.id = fi.seller_fulfilment_id
     WHERE sf.order_id = $1::uuid`,
    [orderId],
  );
  assertEquals(items[0]?.n, 2);

  await cleanupOrder(orderId, userId);
});

fulfilmentTest("duplicate paid fulfilment creation is idempotent", async () => {
  const sellerA = await createPharmacyTenant("Idempotent Seller");
  const { orderId, userId } = await seedPaidOrder([
    { sellerTenantId: sellerA, quantity: 1 },
  ]);

  await ensureSellerFulfilmentsForPaidOrder(orderId);
  await ensureSellerFulfilmentsForPaidOrder(orderId);

  assertEquals(await countFulfilments(orderId), 1);

  await cleanupOrder(orderId, userId);
});

fulfilmentTest("webhook paid path creates fulfilments", async () => {
  const sellerA = await createPharmacyTenant("Webhook Seller");
  const { orderId, userId, profileId } = await seedPaidOrder([
    { sellerTenantId: sellerA },
  ]);

  await testDb.execute(
    `UPDATE marketplace.orders
     SET status = 'awaiting_payment', payment_status = 'pending', paid_at = NULL,
         stripe_checkout_session_id = 'cs_test_fulfil'
     WHERE id = $1::uuid`,
    [orderId],
  );

  const service = new MarketplacePaymentWebhookService();
  const outcome = await service.handleEvent({
    eventId: `evt_fulfil_${crypto.randomUUID()}`,
    eventType: "checkout.session.completed",
    rawEvent: {},
    object: {
      id: "cs_test_fulfil",
      payment_intent: "pi_test_fulfil",
      amount_total: 1999,
      currency: "eur",
      metadata: { marketplace_order_id: orderId },
    },
  });

  assertEquals(outcome.outcome, "processed");
  assertEquals(await countFulfilments(orderId), 1);

  await cleanupOrder(orderId, userId);
  void profileId;
});

fulfilmentTest("seller can list only own fulfilments", async () => {
  const sellerA = await createPharmacyTenant("List A");
  const sellerB = await createPharmacyTenant("List B");
  const { orderId, userId } = await seedPaidOrder([
    { sellerTenantId: sellerA },
    { sellerTenantId: sellerB },
  ]);
  await ensureSellerFulfilmentsForPaidOrder(orderId);

  const listA = await fulfilmentService.listFulfilments(pharmacyActor(sellerA), {});
  const listB = await fulfilmentService.listFulfilments(pharmacyActor(sellerB), {});

  assertEquals(listA.fulfilments.length, 1);
  assertEquals(listB.fulfilments.length, 1);
  assertEquals(listA.fulfilments[0].orderId, orderId);
  assertEquals(listB.fulfilments[0].orderId, orderId);

  await cleanupOrder(orderId, userId);
});

fulfilmentTest("seller cannot read another seller fulfilment", async () => {
  const sellerA = await createPharmacyTenant("Iso A");
  const sellerB = await createPharmacyTenant("Iso B");
  const { orderId, userId } = await seedPaidOrder([
    { sellerTenantId: sellerA },
    { sellerTenantId: sellerB },
  ]);
  await ensureSellerFulfilmentsForPaidOrder(orderId);

  const listA = await fulfilmentService.listFulfilments(pharmacyActor(sellerA), {});
  const fulfilmentIdA = listA.fulfilments[0].id;

  let rejected = false;
  try {
    await fulfilmentService.getFulfilment(pharmacyActor(sellerB), fulfilmentIdA);
  } catch (err) {
    rejected = err instanceof PrescriptionServiceError &&
      err.status === 404;
  }
  assert(rejected);

  await cleanupOrder(orderId, userId);
});

fulfilmentTest("buyer order view exposes safe fulfilment status only", async () => {
  const sellerA = await createPharmacyTenant("Buyer View");
  const { orderId, userId } = await seedPaidOrder([{ sellerTenantId: sellerA }]);
  await ensureSellerFulfilmentsForPaidOrder(orderId);

  const order = await checkoutService.getOrder(userId, orderId);
  assertExists(order.order.sellerFulfilments);
  assertEquals(order.order.sellerFulfilments!.length, 1);
  assertEquals(order.order.sellerFulfilments![0].buyerStatusLabel, "Awaiting seller confirmation");
  assertEquals(order.order.sellerFulfilments![0].status, "pending");

  const serialized = JSON.stringify(order);
  assert(!serialized.includes("seller_tenant_id"));
  assert(!serialized.includes("sellerTenantId"));

  await cleanupOrder(orderId, userId);
});

fulfilmentTest("accept transition works", async () => {
  const sellerA = await createPharmacyTenant("Accept");
  const { orderId, userId } = await seedPaidOrder([{ sellerTenantId: sellerA }]);
  await ensureSellerFulfilmentsForPaidOrder(orderId);

  const list = await fulfilmentService.listFulfilments(pharmacyActor(sellerA), {});
  const updated = await fulfilmentService.accept(
    pharmacyActor(sellerA),
    list.fulfilments[0].id,
  );
  assertEquals(updated.status, "accepted");
  assertExists(updated.acceptedAt);

  await cleanupOrder(orderId, userId);
});

fulfilmentTest("start preparation transition works", async () => {
  const sellerA = await createPharmacyTenant("Prepare");
  const { orderId, userId } = await seedPaidOrder([{ sellerTenantId: sellerA }]);
  await ensureSellerFulfilmentsForPaidOrder(orderId);
  const actor = pharmacyActor(sellerA);
  const id = (await fulfilmentService.listFulfilments(actor, {})).fulfilments[0].id;

  await fulfilmentService.accept(actor, id);
  const updated = await fulfilmentService.startPreparation(actor, id);
  assertEquals(updated.status, "preparing");
  assertExists(updated.preparedAt);

  await cleanupOrder(orderId, userId);
});

fulfilmentTest("mark ready transition works", async () => {
  const sellerA = await createPharmacyTenant("Ready");
  const { orderId, userId } = await seedPaidOrder([{ sellerTenantId: sellerA }]);
  await ensureSellerFulfilmentsForPaidOrder(orderId);
  const actor = pharmacyActor(sellerA);
  const id = (await fulfilmentService.listFulfilments(actor, {})).fulfilments[0].id;

  await fulfilmentService.accept(actor, id);
  await fulfilmentService.startPreparation(actor, id);
  const updated = await fulfilmentService.markReady(actor, id);
  assertEquals(updated.status, "ready_for_pickup");
  assertExists(updated.readyAt);

  await cleanupOrder(orderId, userId);
});

fulfilmentTest("invalid transitions return 409", async () => {
  const sellerA = await createPharmacyTenant("Invalid");
  const { orderId, userId } = await seedPaidOrder([{ sellerTenantId: sellerA }]);
  await ensureSellerFulfilmentsForPaidOrder(orderId);
  const actor = pharmacyActor(sellerA);
  const id = (await fulfilmentService.listFulfilments(actor, {})).fulfilments[0].id;

  let conflict = false;
  try {
    await fulfilmentService.markReady(actor, id);
  } catch (err) {
    conflict = err instanceof PrescriptionServiceError && err.status === 409;
  }
  assert(conflict);

  await cleanupOrder(orderId, userId);
});

fulfilmentTest("cancelled fulfilment cannot be progressed", async () => {
  const sellerA = await createPharmacyTenant("Cancelled");
  const { orderId, userId } = await seedPaidOrder([{ sellerTenantId: sellerA }]);
  await ensureSellerFulfilmentsForPaidOrder(orderId);

  const rows = await testDb.query<{ id: string }>(
    `UPDATE marketplace.seller_fulfilments
     SET status = 'cancelled', cancelled_at = now()
     WHERE order_id = $1::uuid
     RETURNING id::text AS id`,
    [orderId],
  );
  const id = rows[0].id;
  const actor = pharmacyActor(sellerA);

  let conflict = false;
  try {
    await fulfilmentService.accept(actor, id);
  } catch (err) {
    conflict = err instanceof PrescriptionServiceError && err.status === 409;
  }
  assert(conflict);

  await cleanupOrder(orderId, userId);
});
