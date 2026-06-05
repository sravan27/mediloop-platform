/**
 * PR-12 — Marketplace return request tests.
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
  MarketplaceReturnError,
  MarketplaceReturnRequestService,
  _resetMarketplaceReturnRequestServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplaceReturnRequestService.ts";
import { ensureSellerFulfilmentsForPaidOrder } from "../../../backend/modules/marketplace/services/marketplaceSellerFulfilmentCreationService.ts";
import {
  MarketplaceSellerFulfilmentService,
} from "../../../backend/modules/marketplace/services/marketplaceSellerFulfilmentService.ts";
import {
  MarketplaceShipmentService,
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
  "migration_143_marketplace_return_requests.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();
const fulfilmentService = new MarketplaceSellerFulfilmentService();
const shipmentService = new MarketplaceShipmentService();
const returnService = new MarketplaceReturnRequestService();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const returnTest = (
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
    if (name.includes("143")) {
      if (!(await tableExists("marketplace", "return_requests"))) await testDb.query(sql);
      continue;
    }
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

async function seedPaidOrder(
  sellerTenantIds: string[],
  opts: { metadata?: Record<string, unknown>; status?: string } = {},
): Promise<{ orderId: string; userId: string; orderItemIds: string[] }> {
  const buyer = await createBuyer();
  const subtotal = sellerTenantIds.length * 1999;
  const status = opts.status ?? "paid";
  const paymentStatus = status === "paid" ? "paid" : "pending";

  const orderRows = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.orders (
       customer_profile_id, buyer_user_id, status, currency,
       subtotal_amount, total_amount, payment_status, paid_at
     ) VALUES ($1::uuid, $2::uuid, $3, 'EUR', $4, $4, $5,
       CASE WHEN $3 = 'paid' THEN now() ELSE NULL END)
     RETURNING id::text AS id`,
    [buyer.profileId, buyer.userId, status, subtotal, paymentStatus],
  );
  const orderId = orderRows[0].id;
  const metadata = JSON.stringify({
    publicTitle: "Test product",
    returnPolicy: "seller_approval_required",
    ...opts.metadata,
  });
  const orderItemIds: string[] = [];

  for (const sellerTenantId of sellerTenantIds) {
    const items = await testDb.query<{ id: string }>(
      `INSERT INTO marketplace.order_items (
         order_id, listing_id, seller_tenant_id, quantity,
         unit_price_amount, line_total_amount, currency, metadata
       ) VALUES (
         $1::uuid, gen_random_uuid(), $2::uuid, 1,
         1999, 1999, 'EUR', $3::jsonb
       )
       RETURNING id::text AS id`,
      [orderId, sellerTenantId, metadata],
    );
    orderItemIds.push(items[0].id);
  }

  return { orderId, userId: buyer.userId, orderItemIds };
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

async function deliveredOrder(
  sellerTenantId: string,
  opts: { metadata?: Record<string, unknown>; status?: string } = {},
): Promise<{
  orderId: string;
  userId: string;
  orderItemId: string;
  shipmentId: string;
}> {
  const seeded = await seedPaidOrder([sellerTenantId], opts);
  if (seeded.orderId && opts.status !== "awaiting_payment") {
    await ensureSellerFulfilmentsForPaidOrder(seeded.orderId);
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
    const shipmentId = shipments[0].id;
    await shipmentService.markDispatched(actor, shipmentId, {});
    await shipmentService.markDelivered(actor, shipmentId);

    return {
      orderId: seeded.orderId,
      userId: seeded.userId,
      orderItemId: seeded.orderItemIds[0],
      shipmentId,
    };
  }

  return {
    orderId: seeded.orderId,
    userId: seeded.userId,
    orderItemId: seeded.orderItemIds[0],
    shipmentId: "",
  };
}

async function cleanupOrder(orderId: string, userId: string): Promise<void> {
  await testDb.execute(
    `DELETE FROM marketplace.return_request_items
     WHERE return_request_id IN (
       SELECT id FROM marketplace.return_requests WHERE order_id = $1::uuid
     )`,
    [orderId],
  );
  await testDb.execute(
    `DELETE FROM marketplace.return_requests WHERE order_id = $1::uuid`,
    [orderId],
  );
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

returnTest("Marketplace return - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  _resetMarketplaceReturnRequestServiceForTests();
});

returnTest("buyer can create return for delivered eligible item", async () => {
  const seller = await createPharmacyTenant("Return OK");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);

  const result = await returnService.createReturnRequest(userId, orderId, {
    reason: "damaged",
    customerMessage: "Box was crushed",
    items: [{ orderItemId, quantity: 1, reason: "damaged" }],
  });

  assertEquals(result.returnRequests.length, 1);
  assertEquals(result.returnRequests[0].status, "requested");
  assertEquals(result.returnRequests[0].items[0].orderItemId, orderItemId);

  await cleanupOrder(orderId, userId);
});

returnTest("buyer cannot return another buyer order", async () => {
  const seller = await createPharmacyTenant("Return Other");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);
  const other = await createBuyer();

  await assertRejects(
    () =>
      returnService.createReturnRequest(other.userId, orderId, {
        reason: "changed_mind",
        items: [{ orderItemId, quantity: 1, reason: "changed_mind" }],
      }),
    MarketplaceReturnError,
    "Order not found",
  );

  await cleanupOrder(orderId, userId);
});

returnTest("buyer cannot return unpaid order", async () => {
  const seller = await createPharmacyTenant("Return Unpaid");
  const { orderId, userId, orderItemIds } = await seedPaidOrder([seller], {
    status: "awaiting_payment",
  });

  await assertRejects(
    () =>
      returnService.createReturnRequest(userId, orderId, {
        reason: "changed_mind",
        items: [{ orderItemId: orderItemIds[0], quantity: 1, reason: "changed_mind" }],
      }),
    MarketplaceReturnError,
    "paid orders",
  );

  await cleanupOrder(orderId, userId);
});

returnTest("buyer cannot return undelivered order", async () => {
  const seller = await createPharmacyTenant("Return Undelivered");
  const seeded = await seedPaidOrder([seller]);
  await ensureSellerFulfilmentsForPaidOrder(seeded.orderId);
  const actor = pharmacyActor(seller);
  const fulfilmentId = (await fulfilmentService.listFulfilments(actor, {}))
    .fulfilments[0].id;
  await fulfilmentService.accept(actor, fulfilmentId);
  await fulfilmentService.startPreparation(actor, fulfilmentId);
  await fulfilmentService.markReady(actor, fulfilmentId);

  await assertRejects(
    () =>
      returnService.createReturnRequest(seeded.userId, seeded.orderId, {
        reason: "changed_mind",
        items: [{
          orderItemId: seeded.orderItemIds[0],
          quantity: 1,
          reason: "changed_mind",
        }],
      }),
    MarketplaceReturnError,
    "delivered",
  );

  await cleanupOrder(seeded.orderId, seeded.userId);
});

returnTest("buyer cannot return non-returnable item", async () => {
  const seller = await createPharmacyTenant("Return NonRet");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller, {
    metadata: { returnPolicy: "non_returnable" },
  });

  await assertRejects(
    () =>
      returnService.createReturnRequest(userId, orderId, {
        reason: "changed_mind",
        items: [{ orderItemId, quantity: 1, reason: "changed_mind" }],
      }),
    MarketplaceReturnError,
    "not eligible",
  );

  await cleanupOrder(orderId, userId);
});

returnTest("return quantity cannot exceed purchased quantity", async () => {
  const seller = await createPharmacyTenant("Return Qty");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);

  await assertRejects(
    () =>
      returnService.createReturnRequest(userId, orderId, {
        reason: "changed_mind",
        items: [{ orderItemId, quantity: 2, reason: "changed_mind" }],
      }),
    MarketplaceReturnError,
    "cannot exceed purchased",
  );

  await cleanupOrder(orderId, userId);
});

returnTest("duplicate active return request is rejected", async () => {
  const seller = await createPharmacyTenant("Return Dup");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);

  await returnService.createReturnRequest(userId, orderId, {
    reason: "damaged",
    items: [{ orderItemId, quantity: 1, reason: "damaged" }],
  });

  await assertRejects(
    () =>
      returnService.createReturnRequest(userId, orderId, {
        reason: "damaged again",
        items: [{ orderItemId, quantity: 1, reason: "damaged" }],
      }),
    MarketplaceReturnError,
    "active return",
  );

  await cleanupOrder(orderId, userId);
});

returnTest("buyer can cancel requested return", async () => {
  const seller = await createPharmacyTenant("Return Cancel");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);

  const created = await returnService.createReturnRequest(userId, orderId, {
    reason: "changed_mind",
    items: [{ orderItemId, quantity: 1, reason: "changed_mind" }],
  });
  const returnId = created.returnRequests[0].id;

  const cancelled = await returnService.cancelBuyerReturn(userId, returnId);
  assertEquals(cancelled.status, "cancelled");

  await cleanupOrder(orderId, userId);
});

returnTest("seller can list only own returns", async () => {
  const sellerA = await createPharmacyTenant("Return List A");
  const sellerB = await createPharmacyTenant("Return List B");
  const a = await deliveredOrder(sellerA);
  const b = await deliveredOrder(sellerB);

  await returnService.createReturnRequest(a.userId, a.orderId, {
    reason: "damaged",
    items: [{ orderItemId: a.orderItemId, quantity: 1, reason: "damaged" }],
  });
  await returnService.createReturnRequest(b.userId, b.orderId, {
    reason: "damaged",
    items: [{ orderItemId: b.orderItemId, quantity: 1, reason: "damaged" }],
  });

  const listA = await returnService.listSellerReturns(pharmacyActor(sellerA), {});
  const listB = await returnService.listSellerReturns(pharmacyActor(sellerB), {});

  assertEquals(listA.returns.length, 1);
  assertEquals(listB.returns.length, 1);
  assertEquals(listA.returns[0].orderId, a.orderId);
  assertEquals(listB.returns[0].orderId, b.orderId);

  await cleanupOrder(a.orderId, a.userId);
  await cleanupOrder(b.orderId, b.userId);
});

returnTest("seller cannot access another seller return", async () => {
  const sellerA = await createPharmacyTenant("Return Access A");
  const sellerB = await createPharmacyTenant("Return Access B");
  const a = await deliveredOrder(sellerA);

  const created = await returnService.createReturnRequest(a.userId, a.orderId, {
    reason: "damaged",
    items: [{ orderItemId: a.orderItemId, quantity: 1, reason: "damaged" }],
  });
  const returnId = created.returnRequests[0].id;

  await assertRejects(
    () => returnService.getSellerReturn(pharmacyActor(sellerB), returnId),
    PrescriptionServiceError,
    "does not exist",
  );

  await cleanupOrder(a.orderId, a.userId);
});

returnTest("seller can approve return", async () => {
  const seller = await createPharmacyTenant("Return Approve");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);

  const created = await returnService.createReturnRequest(userId, orderId, {
    reason: "damaged",
    items: [{ orderItemId, quantity: 1, reason: "damaged" }],
  });
  const returnId = created.returnRequests[0].id;

  const approved = await returnService.approveReturn(pharmacyActor(seller), returnId, {
    sellerMessage: "Approved — please ship back",
  });
  assertEquals(approved.status, "approved");
  assertExists(approved.approvedAt);

  await cleanupOrder(orderId, userId);
});

returnTest("seller can reject return", async () => {
  const seller = await createPharmacyTenant("Return Reject");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);

  const created = await returnService.createReturnRequest(userId, orderId, {
    reason: "changed_mind",
    items: [{ orderItemId, quantity: 1, reason: "changed_mind" }],
  });
  const returnId = created.returnRequests[0].id;

  const rejected = await returnService.rejectReturn(pharmacyActor(seller), returnId, {
    sellerMessage: "Outside return window",
  });
  assertEquals(rejected.status, "rejected");
  assertExists(rejected.rejectedAt);

  await cleanupOrder(orderId, userId);
});

returnTest("seller can mark approved return as received", async () => {
  const seller = await createPharmacyTenant("Return Received");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);

  const created = await returnService.createReturnRequest(userId, orderId, {
    reason: "damaged",
    items: [{ orderItemId, quantity: 1, reason: "damaged" }],
  });
  const returnId = created.returnRequests[0].id;
  await returnService.approveReturn(pharmacyActor(seller), returnId, {});

  const received = await returnService.markReceived(pharmacyActor(seller), returnId);
  assertEquals(received.status, "refund_pending");
  assertEquals(received.refundStatus, "pending");
  assertExists(received.receivedAt);

  await cleanupOrder(orderId, userId);
});

returnTest("invalid transitions return 409", async () => {
  const seller = await createPharmacyTenant("Return Invalid");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);

  const created = await returnService.createReturnRequest(userId, orderId, {
    reason: "damaged",
    items: [{ orderItemId, quantity: 1, reason: "damaged" }],
  });
  const returnId = created.returnRequests[0].id;

  await assertRejects(
    () => returnService.markReceived(pharmacyActor(seller), returnId),
    PrescriptionServiceError,
    "Cannot transition",
  );

  await returnService.rejectReturn(pharmacyActor(seller), returnId, {});

  await assertRejects(
    () => returnService.cancelBuyerReturn(userId, returnId),
    MarketplaceReturnError,
    "Cannot transition",
  );

  await cleanupOrder(orderId, userId);
});

returnTest("no clinical prescription or payout data exposed", async () => {
  const seller = await createPharmacyTenant("Return Safe");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller, {
    metadata: {
      returnPolicy: "seller_approval_required",
      diagnosisCode: "E11",
      payoutAccountId: "acct_secret",
      prescriptionNumber: "RX-123",
    },
  });

  const created = await returnService.createReturnRequest(userId, orderId, {
    reason: "damaged",
    items: [{ orderItemId, quantity: 1, reason: "damaged" }],
  });

  const json = JSON.stringify(created);
  assert(!json.includes("diagnosisCode"));
  assert(!json.includes("payoutAccountId"));
  assert(!json.includes("regulatoryType"));
  assert(!json.includes("prescription"));
  assert(!json.includes("buyerUserId"));
  assert(!json.includes("customerProfileId"));

  const sellerView = await returnService.getSellerReturn(
    pharmacyActor(seller),
    created.returnRequests[0].id,
  );
  const sellerJson = JSON.stringify(sellerView);
  assert(!sellerJson.includes("diagnosisCode"));
  assert(!sellerJson.includes("payoutAccountId"));

  await cleanupOrder(orderId, userId);
});
