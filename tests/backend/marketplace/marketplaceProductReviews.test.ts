/**
 * PR-14 — Marketplace product reviews and ratings.
 */

import {
  assert,
  assertEquals,
  assertExists,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import {
  AdminMarketplaceReviewService,
  _resetAdminMarketplaceReviewServiceForTests,
} from "../../../backend/modules/marketplace/services/adminMarketplaceReviewService.ts";
import {
  MarketplaceProductReviewError,
  MarketplaceProductReviewService,
  _resetMarketplaceProductReviewServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplaceProductReviewService.ts";
import {
  PublicMarketplaceReviewService,
  _resetPublicMarketplaceReviewServiceForTests,
} from "../../../backend/modules/marketplace/services/publicMarketplaceReviewService.ts";
import { ensureSellerFulfilmentsForPaidOrder } from "../../../backend/modules/marketplace/services/marketplaceSellerFulfilmentCreationService.ts";
import { MarketplaceSellerFulfilmentService } from "../../../backend/modules/marketplace/services/marketplaceSellerFulfilmentService.ts";
import { MarketplaceShipmentService } from "../../../backend/modules/marketplace/services/marketplaceShipmentService.ts";
import type { MarketplaceSellerActor } from "../../../backend/modules/marketplace/types/sellerFulfilment.ts";
import {
  formatReviewerAlias,
  isItemReviewableFromMetadata,
} from "../../../backend/modules/marketplace/types/productReview.ts";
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
  "migration_145_marketplace_product_reviews.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();
const reviewService = new MarketplaceProductReviewService();
const publicReviewService = new PublicMarketplaceReviewService();
const adminReviewService = new AdminMarketplaceReviewService();
const fulfilmentService = new MarketplaceSellerFulfilmentService();
const shipmentService = new MarketplaceShipmentService();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const reviewTest = (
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
    if (name.includes("145")) {
      if (!(await tableExists("marketplace", "product_reviews"))) await testDb.query(sql);
      continue;
    }
    if (name.includes("142")) {
      if (!(await tableExists("marketplace", "shipments"))) await testDb.query(sql);
      continue;
    }
    if (name.includes("141")) {
      if (!(await tableExists("marketplace", "seller_fulfilments"))) await testDb.query(sql);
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
      if (!(await tableExists("marketplace", "customer_profiles"))) await testDb.query(sql);
      continue;
    }
    if (name.includes("057")) {
      if (!(await tableExists("public", "domain_event_outbox"))) await testDb.query(sql);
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

async function createBuyer(
  displayName?: string,
): Promise<{ userId: string; profileId: string }> {
  const email = `buyer-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword("BuyerTest!@#456");

  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, $3, 'patient', r.id, true, true
     FROM public.roles r WHERE r.name = 'patient' LIMIT 1
     RETURNING id::text AS id`,
    [email, hash, displayName ?? "Sam Buyer"],
  );
  const userId = users[0].id;

  const profiles = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.customer_profiles (user_id, profile_origin, display_name)
     VALUES ($1::uuid, 'public_signup', $2)
     RETURNING id::text AS id`,
    [userId, displayName ?? "Sam Buyer"],
  );

  return { userId, profileId: profiles[0].id };
}

async function seedPaidOrder(
  sellerTenantIds: string[],
  opts: { metadata?: Record<string, unknown>; status?: string; listingId?: string } = {},
): Promise<{
  orderId: string;
  userId: string;
  orderItemIds: string[];
  listingIds: string[];
}> {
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
    regulatoryType: "otc",
    isMarketplaceEligible: true,
    ...opts.metadata,
  });
  const orderItemIds: string[] = [];
  const listingIds: string[] = [];

  for (const sellerTenantId of sellerTenantIds) {
    const listingId = opts.listingId ?? crypto.randomUUID();
    listingIds.push(listingId);
    const items = await testDb.query<{ id: string }>(
      `INSERT INTO marketplace.order_items (
         order_id, listing_id, seller_tenant_id, quantity,
         unit_price_amount, line_total_amount, currency, metadata
       ) VALUES (
         $1::uuid, $2::uuid, $3::uuid, 1,
         1999, 1999, 'EUR', $4::jsonb
       )
       RETURNING id::text AS id`,
      [orderId, listingId, sellerTenantId, metadata],
    );
    orderItemIds.push(items[0].id);
  }

  return {
    orderId,
    userId: buyer.userId,
    orderItemIds,
    listingIds,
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

async function deliveredOrder(
  sellerTenantId: string,
  opts: { metadata?: Record<string, unknown>; status?: string; listingId?: string } = {},
): Promise<{
  orderId: string;
  userId: string;
  orderItemId: string;
  listingId: string;
}> {
  const seeded = await seedPaidOrder([sellerTenantId], opts);
  await ensureSellerFulfilmentsForPaidOrder(seeded.orderId);
  const actor = pharmacyActor(sellerTenantId);
  const fulfilmentId = (await fulfilmentService.listFulfilments(actor, {}))
    .fulfilments[0].id;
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
    listingId: seeded.listingIds[0],
  };
}

async function cleanupOrder(orderId: string, userId: string): Promise<void> {
  await testDb.execute(
    `DELETE FROM marketplace.review_votes
     WHERE review_id IN (
       SELECT id FROM marketplace.product_reviews WHERE order_id = $1::uuid
     )`,
    [orderId],
  );
  await testDb.execute(
    `DELETE FROM marketplace.product_reviews WHERE order_id = $1::uuid`,
    [orderId],
  );
  await testDb.execute(`DELETE FROM marketplace.shipments WHERE order_id = $1::uuid`, [
    orderId,
  ]);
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

Deno.test("formatReviewerAlias masks names", () => {
  assertEquals(formatReviewerAlias("Sam Buyer", null), "S*** B.");
  assertEquals(formatReviewerAlias(null, null), "Verified buyer");
});

Deno.test("isItemReviewableFromMetadata blocks prescription-like items", () => {
  assertEquals(
    isItemReviewableFromMetadata({ regulatoryType: "prescription_required" }),
    false,
  );
  assertEquals(isItemReviewableFromMetadata({ regulatoryType: "otc" }), true);
});

reviewTest("Marketplace reviews - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  _resetMarketplaceProductReviewServiceForTests();
  _resetPublicMarketplaceReviewServiceForTests();
  _resetAdminMarketplaceReviewServiceForTests();
});

reviewTest("buyer can review delivered purchased item", async () => {
  const seller = await createPharmacyTenant("Review OK");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);

  const { review } = await reviewService.createReview(userId, orderId, orderItemId, {
    rating: 5,
    title: "Great",
    body: "Works well",
  });

  assertEquals(review.status, "pending");
  assertEquals(review.rating, 5);
  assertEquals(review.isVerifiedPurchase, true);

  await cleanupOrder(orderId, userId);
});

reviewTest("buyer cannot review unpaid order item", async () => {
  const seller = await createPharmacyTenant("Review Unpaid");
  const seeded = await seedPaidOrder([seller], { status: "awaiting_payment" });

  await assertRejects(
    () =>
      reviewService.createReview(
        seeded.userId,
        seeded.orderId,
        seeded.orderItemIds[0],
        { rating: 4 },
      ),
    MarketplaceProductReviewError,
    "paid",
  );

  await cleanupOrder(seeded.orderId, seeded.userId);
});

reviewTest("buyer cannot review undelivered item", async () => {
  const seller = await createPharmacyTenant("Review Undelivered");
  const seeded = await seedPaidOrder([seller]);
  await ensureSellerFulfilmentsForPaidOrder(seeded.orderId);

  await assertRejects(
    () =>
      reviewService.createReview(
        seeded.userId,
        seeded.orderId,
        seeded.orderItemIds[0],
        { rating: 3 },
      ),
    MarketplaceProductReviewError,
    "eligible",
  );

  await cleanupOrder(seeded.orderId, seeded.userId);
});

reviewTest("buyer cannot review another buyer order item", async () => {
  const seller = await createPharmacyTenant("Review Other");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);
  const other = await createBuyer();

  await assertRejects(
    () =>
      reviewService.createReview(other.userId, orderId, orderItemId, { rating: 2 }),
    MarketplaceProductReviewError,
    "not found",
  );

  await cleanupOrder(orderId, userId);
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [other.userId]);
});

reviewTest("buyer cannot review same order item twice", async () => {
  const seller = await createPharmacyTenant("Review Dup");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);

  await reviewService.createReview(userId, orderId, orderItemId, { rating: 4 });

  await assertRejects(
    () => reviewService.createReview(userId, orderId, orderItemId, { rating: 3 }),
    MarketplaceProductReviewError,
    "already reviewed",
  );

  await cleanupOrder(orderId, userId);
});

reviewTest("rating must be 1-5", async () => {
  const seller = await createPharmacyTenant("Review Rating");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);

  await assertRejects(
    () => reviewService.createReview(userId, orderId, orderItemId, { rating: 0 }),
    MarketplaceProductReviewError,
    "between 1 and 5",
  );

  await cleanupOrder(orderId, userId);
});

reviewTest("prescription-like item is blocked", async () => {
  const seller = await createPharmacyTenant("Review Rx");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller, {
    metadata: { regulatoryType: "prescription_required", isPrescription: true },
  });

  await assertRejects(
    () => reviewService.createReview(userId, orderId, orderItemId, { rating: 5 }),
    MarketplaceProductReviewError,
    "cannot be reviewed",
  );

  await cleanupOrder(orderId, userId);
});

reviewTest("public list shows only published reviews without private fields", async () => {
  const seller = await createPharmacyTenant("Review Public");
  const listingId = crypto.randomUUID();
  const { orderId, userId, orderItemId } = await deliveredOrder(seller, { listingId });

  await reviewService.createReview(userId, orderId, orderItemId, {
    rating: 4,
    title: "Pending only",
  });

  const beforePublish = await publicReviewService.listPublishedReviews(listingId, {});
  assertEquals(beforePublish.reviews.length, 0);

  const pending = await testDb.query<{ id: string }>(
    `SELECT id::text AS id FROM marketplace.product_reviews
     WHERE order_item_id = $1::uuid LIMIT 1`,
    [orderItemId],
  );
  await adminReviewService.publish(pending[0].id);

  const published = await publicReviewService.listPublishedReviews(listingId, {});
  assertEquals(published.reviews.length, 1);
  const json = JSON.stringify(published);
  assert(!json.includes(userId));
  assert(!json.includes(orderId));
  assert(!json.includes("prescription"));
  assertEquals(published.reviews[0].verifiedPurchase, true);
  assertExists(published.reviews[0].reviewerAlias);

  await cleanupOrder(orderId, userId);
});

reviewTest("rating summary calculates average count distribution", async () => {
  const seller = await createPharmacyTenant("Review Summary");
  const listingId = crypto.randomUUID();

  for (const rating of [4, 5]) {
    const { orderId, userId, orderItemId } = await deliveredOrder(seller, {
      listingId,
    });
    const { review } = await reviewService.createReview(userId, orderId, orderItemId, {
      rating,
    });
    await adminReviewService.publish(review.id);
    await cleanupOrder(orderId, userId);
  }

  const summary = await publicReviewService.getRatingSummary(listingId);
  assertEquals(summary.ratingCount, 2);
  assertEquals(summary.averageRating, 4.5);
  assertEquals(summary.ratingDistribution["4"], 1);
  assertEquals(summary.ratingDistribution["5"], 1);
});

reviewTest("buyer can edit own review and moves published to pending", async () => {
  const seller = await createPharmacyTenant("Review Edit");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);
  const created = await reviewService.createReview(userId, orderId, orderItemId, {
    rating: 3,
    body: "OK",
  });
  await adminReviewService.publish(created.review.id);

  const updated = await reviewService.updateReview(userId, created.review.id, {
    rating: 5,
    body: "Better now",
  });
  assertEquals(updated.review.status, "pending");
  assertEquals(updated.review.rating, 5);

  await cleanupOrder(orderId, userId);
});

reviewTest("buyer can hide own review", async () => {
  const seller = await createPharmacyTenant("Review Hide");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);
  const created = await reviewService.createReview(userId, orderId, orderItemId, {
    rating: 2,
  });

  const hidden = await reviewService.hideReview(userId, created.review.id);
  assertEquals(hidden.review.status, "hidden");

  await cleanupOrder(orderId, userId);
});

reviewTest("helpful vote add remove and duplicate idempotent", async () => {
  const seller = await createPharmacyTenant("Review Vote");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);
  const voter = await createBuyer("Voter One");
  const created = await reviewService.createReview(userId, orderId, orderItemId, {
    rating: 5,
  });
  await adminReviewService.publish(created.review.id);

  await reviewService.upsertVote(voter.userId, created.review.id, {
    voteType: "helpful",
  });
  await reviewService.upsertVote(voter.userId, created.review.id, {
    voteType: "helpful",
  });
  await reviewService.removeVote(voter.userId, created.review.id);

  await cleanupOrder(orderId, userId);
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [voter.userId]);
});

reviewTest("user cannot vote on hidden review", async () => {
  const seller = await createPharmacyTenant("Review Vote Hidden");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);
  const voter = await createBuyer();
  const created = await reviewService.createReview(userId, orderId, orderItemId, {
    rating: 1,
  });
  await adminReviewService.hide(created.review.id);

  await assertRejects(
    () =>
      reviewService.upsertVote(voter.userId, created.review.id, { voteType: "helpful" }),
    MarketplaceProductReviewError,
    "published",
  );

  await cleanupOrder(orderId, userId);
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [voter.userId]);
});

reviewTest("admin publish reject hide", async () => {
  const seller = await createPharmacyTenant("Review Admin");
  const { orderId, userId, orderItemId } = await deliveredOrder(seller);
  const created = await reviewService.createReview(userId, orderId, orderItemId, {
    rating: 4,
  });

  const pub = await adminReviewService.publish(created.review.id);
  assertEquals(pub.review.status, "published");

  const rej = await adminReviewService.reject(created.review.id);
  assertEquals(rej.review.status, "rejected");

  const hid = await adminReviewService.hide(created.review.id);
  assertEquals(hid.review.status, "hidden");

  await cleanupOrder(orderId, userId);
});
