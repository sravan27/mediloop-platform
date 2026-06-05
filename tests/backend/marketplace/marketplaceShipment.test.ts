/**
 * PR-11 — Marketplace shipping / delivery workflow tests.
 */

import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import { MarketplaceCheckoutService } from "../../../backend/modules/marketplace/services/marketplaceCheckoutService.ts";
import {
  marketplaceOrderShippingAddressService,
  parseShippingAddressInput,
} from "../../../backend/modules/marketplace/services/marketplaceOrderShippingAddressService.ts";
import { ensureSellerFulfilmentsForPaidOrder } from "../../../backend/modules/marketplace/services/marketplaceSellerFulfilmentCreationService.ts";
import {
  ensureShipmentForReadyFulfilment,
} from "../../../backend/modules/marketplace/services/marketplaceShipmentCreationService.ts";
import {
  MarketplaceSellerFulfilmentService,
} from "../../../backend/modules/marketplace/services/marketplaceSellerFulfilmentService.ts";
import {
  MarketplaceShipmentService,
  _resetMarketplaceShipmentServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplaceShipmentService.ts";
import type { MarketplaceSellerActor } from "../../../backend/modules/marketplace/types/sellerFulfilment.ts";
import { TestDb } from "../../utils/testDb.ts";

const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_057_domain_event_outbox.sql",
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_139_marketplace_orders.sql",
  "migration_140_marketplace_order_payment.sql",
  "migration_141_marketplace_seller_fulfilments.sql",
  "migration_142_marketplace_shipping_delivery.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();
const fulfilmentService = new MarketplaceSellerFulfilmentService();
const shipmentService = new MarketplaceShipmentService();
const checkoutService = new MarketplaceCheckoutService();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const shipmentTest = (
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
    if (name.includes("142")) {
      if (!(await tableExists("marketplace", "shipments"))) await testDb.query(sql);
      continue;
    }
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

async function seedPaidOrder(sellerTenantIds: string[]): Promise<{
  orderId: string;
  userId: string;
}> {
  const buyer = await createBuyer();
  const subtotal = sellerTenantIds.length * 1999;

  const orderRows = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.orders (
       customer_profile_id, buyer_user_id, status, currency,
       subtotal_amount, total_amount, payment_status, paid_at
     ) VALUES ($1::uuid, $2::uuid, 'paid', 'EUR', $3, $3, 'paid', now())
     RETURNING id::text AS id`,
    [buyer.profileId, buyer.userId, subtotal],
  );
  const orderId = orderRows[0].id;

  for (const sellerTenantId of sellerTenantIds) {
    await testDb.execute(
      `INSERT INTO marketplace.order_items (
         order_id, listing_id, seller_tenant_id, quantity,
         unit_price_amount, line_total_amount, currency, metadata
       ) VALUES (
         $1::uuid, gen_random_uuid(), $2::uuid, 1,
         1999, 1999, 'EUR', '{"publicTitle":"Test product"}'::jsonb
       )`,
      [orderId, sellerTenantId],
    );
  }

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

async function readyFulfilmentWithShipment(
  sellerTenantId: string,
): Promise<{ orderId: string; userId: string; fulfilmentId: string; shipmentId: string }> {
  const { orderId, userId } = await seedPaidOrder([sellerTenantId]);
  await ensureSellerFulfilmentsForPaidOrder(orderId);
  const actor = pharmacyActor(sellerTenantId);
  const list = await fulfilmentService.listFulfilments(actor, {});
  const fulfilmentId = list.fulfilments[0].id;
  await fulfilmentService.accept(actor, fulfilmentId);
  await fulfilmentService.startPreparation(actor, fulfilmentId);
  await fulfilmentService.markReady(actor, fulfilmentId);

  const shipments = await testDb.query<{ id: string }>(
    `SELECT id::text AS id FROM marketplace.shipments
     WHERE seller_fulfilment_id = $1::uuid`,
    [fulfilmentId],
  );

  return {
    orderId,
    userId,
    fulfilmentId,
    shipmentId: shipments[0].id,
  };
}

async function cleanupOrder(orderId: string, userId: string): Promise<void> {
  await testDb.execute(`DELETE FROM marketplace.shipments WHERE order_id = $1::uuid`, [
    orderId,
  ]);
  await testDb.execute(
    `DELETE FROM marketplace.order_shipping_addresses WHERE order_id = $1::uuid`,
    [orderId],
  );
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
  await testDb.execute(`DELETE FROM marketplace.orders WHERE id = $1::uuid`, [orderId]);
  await testDb.execute(
    `DELETE FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
    [userId],
  );
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
}

const sampleAddress = parseShippingAddressInput({
  fullName: "Jane Shopper",
  phone: "+352123456",
  email: "jane@example.com",
  addressLine1: "1 Rue de la Gare",
  postalCode: "1234",
  city: "Luxembourg",
  country: "LU",
});

shipmentTest("Marketplace shipment - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  _resetMarketplaceShipmentServiceForTests();
});

shipmentTest("shipment created when fulfilment becomes ready", async () => {
  const seller = await createPharmacyTenant("Ready Ship");
  const { orderId, userId, shipmentId } = await readyFulfilmentWithShipment(seller);

  assertExists(shipmentId);
  const row = await testDb.query<{ status: string }>(
    `SELECT status FROM marketplace.shipments WHERE id = $1::uuid`,
    [shipmentId],
  );
  assertEquals(row[0]?.status, "ready_for_dispatch");

  await cleanupOrder(orderId, userId);
});

shipmentTest("shipment creation is idempotent", async () => {
  const seller = await createPharmacyTenant("Idempotent Ship");
  const { orderId, userId, fulfilmentId } = await readyFulfilmentWithShipment(seller);

  await ensureShipmentForReadyFulfilment(fulfilmentId);
  const count = await testDb.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM marketplace.shipments WHERE seller_fulfilment_id = $1::uuid`,
    [fulfilmentId],
  );
  assertEquals(count[0]?.n, 1);

  await cleanupOrder(orderId, userId);
});

shipmentTest("multiple sellers create multiple shipments", async () => {
  const sellerA = await createPharmacyTenant("Ship A");
  const sellerB = await createPharmacyTenant("Ship B");
  const { orderId, userId } = await seedPaidOrder([sellerA, sellerB]);
  await ensureSellerFulfilmentsForPaidOrder(orderId);

  for (const tenantId of [sellerA, sellerB]) {
    const actor = pharmacyActor(tenantId);
    const id = (await fulfilmentService.listFulfilments(actor, {})).fulfilments[0].id;
    await fulfilmentService.accept(actor, id);
    await fulfilmentService.startPreparation(actor, id);
    await fulfilmentService.markReady(actor, id);
  }

  const count = await testDb.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM marketplace.shipments WHERE order_id = $1::uuid`,
    [orderId],
  );
  assertEquals(count[0]?.n, 2);

  await cleanupOrder(orderId, userId);
});

shipmentTest("seller can list only own shipments", async () => {
  const sellerA = await createPharmacyTenant("List Ship A");
  const sellerB = await createPharmacyTenant("List Ship B");
  const a = await readyFulfilmentWithShipment(sellerA);
  const b = await readyFulfilmentWithShipment(sellerB);

  const listA = await shipmentService.listSellerShipments(pharmacyActor(sellerA), {});
  const listB = await shipmentService.listSellerShipments(pharmacyActor(sellerB), {});

  assertEquals(listA.shipments.length, 1);
  assertEquals(listB.shipments.length, 1);
  assertEquals(listA.shipments[0].id, a.shipmentId);
  assertEquals(listB.shipments[0].id, b.shipmentId);

  await cleanupOrder(a.orderId, a.userId);
  await cleanupOrder(b.orderId, b.userId);
});

shipmentTest("seller cannot access another seller shipment", async () => {
  const sellerA = await createPharmacyTenant("Iso Ship A");
  const sellerB = await createPharmacyTenant("Iso Ship B");
  const a = await readyFulfilmentWithShipment(sellerA);

  let rejected = false;
  try {
    await shipmentService.getSellerShipment(pharmacyActor(sellerB), a.shipmentId);
  } catch (err) {
    rejected = err instanceof PrescriptionServiceError && err.status === 404;
  }
  assert(rejected);

  await cleanupOrder(a.orderId, a.userId);
});

shipmentTest("buyer can see safe shipment status for own order", async () => {
  const seller = await createPharmacyTenant("Buyer Ship");
  const { orderId, userId, shipmentId } = await readyFulfilmentWithShipment(seller);

  await marketplaceOrderShippingAddressService.saveShippingAddress(
    userId,
    orderId,
    sampleAddress,
  );

  const order = await checkoutService.getOrder(userId, orderId);
  assertExists(order.order.shipments);
  assertEquals(order.order.shipments!.length, 1);
  assertEquals(order.order.shipments![0].buyerStatusLabel, "Ready for dispatch");

  const serialized = JSON.stringify(order);
  assert(!serialized.includes("seller_tenant_id"));
  assert(!serialized.includes("prescription"));
  assert(!serialized.includes("payout"));

  await cleanupOrder(orderId, userId);
  void shipmentId;
});

shipmentTest("buyer cannot read another buyer order", async () => {
  const seller = await createPharmacyTenant("Other Buyer");
  const { orderId, userId } = await readyFulfilmentWithShipment(seller);
  const other = await createBuyer();

  let rejected = false;
  try {
    await checkoutService.getOrder(other.userId, orderId);
  } catch (err) {
    rejected = err instanceof Error && err.message.includes("Order not found");
  }
  assert(rejected);

  await cleanupOrder(orderId, userId);
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [other.userId]);
  await testDb.execute(
    `DELETE FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
    [other.userId],
  );
});

shipmentTest("mark dispatched works", async () => {
  const seller = await createPharmacyTenant("Dispatch");
  const { orderId, userId, shipmentId } = await readyFulfilmentWithShipment(seller);
  const actor = pharmacyActor(seller);

  const updated = await shipmentService.markDispatched(actor, shipmentId, {
    carrierName: "PostLux",
    trackingNumber: "TRACK-123",
  });
  assertEquals(updated.status, "dispatched");
  assertEquals(updated.carrierName, "PostLux");

  await cleanupOrder(orderId, userId);
});

shipmentTest("mark delivered works", async () => {
  const seller = await createPharmacyTenant("Delivered");
  const { orderId, userId, shipmentId } = await readyFulfilmentWithShipment(seller);
  const actor = pharmacyActor(seller);

  await shipmentService.markDispatched(actor, shipmentId, {});
  const updated = await shipmentService.markDelivered(actor, shipmentId);
  assertEquals(updated.status, "delivered");

  await cleanupOrder(orderId, userId);
});

shipmentTest("mark failed works", async () => {
  const seller = await createPharmacyTenant("Failed");
  const { orderId, userId, shipmentId } = await readyFulfilmentWithShipment(seller);
  const actor = pharmacyActor(seller);

  await shipmentService.markDispatched(actor, shipmentId, {});
  const updated = await shipmentService.markFailed(actor, shipmentId);
  assertEquals(updated.status, "failed");

  await cleanupOrder(orderId, userId);
});

shipmentTest("invalid shipment transitions return 409", async () => {
  const seller = await createPharmacyTenant("Invalid Ship");
  const { orderId, userId, shipmentId } = await readyFulfilmentWithShipment(seller);
  const actor = pharmacyActor(seller);

  let conflict = false;
  try {
    await shipmentService.markDelivered(actor, shipmentId);
  } catch (err) {
    conflict = err instanceof PrescriptionServiceError && err.status === 409;
  }
  assert(conflict);

  await cleanupOrder(orderId, userId);
});

shipmentTest("shipping address snapshot is stored safely", async () => {
  const seller = await createPharmacyTenant("Address");
  const { orderId, userId } = await seedPaidOrder([seller]);

  await marketplaceOrderShippingAddressService.saveShippingAddress(
    userId,
    orderId,
    sampleAddress,
  );

  const stored = await marketplaceOrderShippingAddressService.getShippingAddressForOrder(
    orderId,
  );
  assertExists(stored);
  assertEquals(stored.fullName, "Jane Shopper");
  assertEquals(stored.city, "Luxembourg");

  await cleanupOrder(orderId, userId);
});
