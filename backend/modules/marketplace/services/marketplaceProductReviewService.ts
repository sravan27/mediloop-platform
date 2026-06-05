/**
 * PR-14 — Marketplace product reviews (buyer + votes).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  assertProfileAllowsMarketplaceAuth,
  ensureMarketplaceCustomerRecords,
  getCustomerProfile,
} from "./marketplaceCustomerProfileService.ts";
import {
  formatReviewerAlias,
  isItemReviewableFromMetadata,
  type BuyerProductReviewResponse,
  type ReviewStatus,
  type ReviewVoteType,
} from "../types/productReview.ts";
import {
  isSupplierSellerTenantId,
  recordSupplierAnalyticsEvent,
} from "./marketplaceSupplierAnalyticsRecorder.ts";
import { emitSupplierReviewSubmittedWebhook } from "./marketplaceSupplierWebhookEventBridge.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class MarketplaceProductReviewError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "MarketplaceProductReviewError";
  }
}

function parseUuid(id: string, field: string): string {
  const trimmed = id.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new MarketplaceProductReviewError(`${field} must be a UUID.`, "invalid_id");
  }
  return trimmed;
}

function parseRating(raw: unknown): number {
  const rating = Number(raw);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new MarketplaceProductReviewError(
      "rating must be an integer between 1 and 5.",
      "INVALID_RATING",
    );
  }
  return rating;
}

function parseOptionalText(raw: unknown, field: string, maxLen: number): string | null {
  if (raw == null || raw === "") return null;
  const value = String(raw).trim();
  if (!value) return null;
  if (value.length > maxLen) {
    throw new MarketplaceProductReviewError(
      `${field} must be at most ${maxLen} characters.`,
      "INVALID_REVIEW_FIELD",
    );
  }
  return value;
}

async function getProfileIdForUser(userId: string): Promise<string> {
  let profile = await getCustomerProfile(userId);
  if (!profile) {
    const ensured = await ensureMarketplaceCustomerRecords(userId, {
      profileOrigin: "unknown",
      touchLogin: false,
    });
    profile = ensured.profile;
  }
  assertProfileAllowsMarketplaceAuth(profile);
  return profile.id;
}

type ReviewRow = {
  id: string;
  order_id: string;
  order_item_id: string;
  listing_id: string;
  buyer_user_id: string;
  customer_profile_id: string;
  seller_tenant_id: string;
  rating: number;
  title: string | null;
  body: string | null;
  status: ReviewStatus;
  is_verified_purchase: boolean;
  submitted_at: string;
  published_at: string | null;
  rejected_at: string | null;
  created_at: string;
  updated_at: string;
  display_name: string | null;
  full_name: string | null;
};

function mapReviewRow(row: Record<string, unknown>): ReviewRow {
  return {
    id: String(row.id),
    order_id: String(row.order_id),
    order_item_id: String(row.order_item_id),
    listing_id: String(row.listing_id),
    buyer_user_id: String(row.buyer_user_id),
    customer_profile_id: String(row.customer_profile_id),
    seller_tenant_id: String(row.seller_tenant_id),
    rating: Number(row.rating),
    title: row.title == null ? null : String(row.title),
    body: row.body == null ? null : String(row.body),
    status: String(row.status) as ReviewStatus,
    is_verified_purchase: Boolean(row.is_verified_purchase),
    submitted_at: String(row.submitted_at),
    published_at: row.published_at == null ? null : String(row.published_at),
    rejected_at: row.rejected_at == null ? null : String(row.rejected_at),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    display_name: row.display_name == null ? null : String(row.display_name),
    full_name: row.full_name == null ? null : String(row.full_name),
  };
}

function toBuyerResponse(row: ReviewRow): BuyerProductReviewResponse {
  return {
    id: row.id,
    orderId: row.order_id,
    orderItemId: row.order_item_id,
    listingId: row.listing_id,
    rating: row.rating,
    title: row.title,
    body: row.body,
    status: row.status,
    isVerifiedPurchase: row.is_verified_purchase,
    submittedAt: row.submitted_at,
    publishedAt: row.published_at,
    rejectedAt: row.rejected_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    displayName: formatReviewerAlias(row.display_name, row.full_name),
  };
}

const REVIEW_SELECT = `
  pr.id::text, pr.order_id::text, pr.order_item_id::text, pr.listing_id::text,
  pr.buyer_user_id::text, pr.customer_profile_id::text, pr.seller_tenant_id::text,
  pr.rating, pr.title, pr.body, pr.status, pr.is_verified_purchase,
  pr.submitted_at::text, pr.published_at::text, pr.rejected_at::text,
  pr.created_at::text, pr.updated_at::text,
  cp.display_name, u.full_name
`;

async function loadReviewById(reviewId: string): Promise<ReviewRow | null> {
  const result = await postgresService.query(
    `SELECT ${REVIEW_SELECT}
     FROM marketplace.product_reviews pr
     JOIN marketplace.customer_profiles cp ON cp.id = pr.customer_profile_id
     JOIN auth.users u ON u.id = pr.buyer_user_id
     WHERE pr.id = $1::uuid
     LIMIT 1`,
    [reviewId],
  );
  if (!result.rows.length) return null;
  return mapReviewRow(result.rows[0] as Record<string, unknown>);
}

async function assertSellerShipmentDelivered(
  orderId: string,
  sellerTenantId: string,
): Promise<void> {
  const result = await postgresService.query(
    `SELECT status FROM marketplace.shipments
     WHERE order_id = $1::uuid AND seller_tenant_id = $2::uuid
     ORDER BY created_at DESC
     LIMIT 1`,
    [orderId, sellerTenantId],
  );

  if (!result.rows.length || String(result.rows[0].status) !== "delivered") {
    throw new MarketplaceProductReviewError(
      "Item is not eligible for review until delivery is confirmed.",
      "REVIEW_NOT_ELIGIBLE",
      {
        shipmentStatus: result.rows.length
          ? String((result.rows[0] as Record<string, unknown>).status)
          : null,
      },
    );
  }
}

type OrderItemContext = {
  orderId: string;
  orderItemId: string;
  listingId: string;
  sellerTenantId: string;
  orderStatus: string;
  metadata: Record<string, unknown>;
  profileId: string;
};

async function loadOrderItemContext(
  userId: string,
  orderId: string,
  orderItemId: string,
): Promise<OrderItemContext> {
  const profileId = await getProfileIdForUser(userId);
  const result = await postgresService.query(
    `SELECT o.id::text AS order_id, o.status AS order_status,
            oi.id::text AS order_item_id, oi.listing_id::text AS listing_id,
            oi.seller_tenant_id::text AS seller_tenant_id, oi.metadata
     FROM marketplace.orders o
     JOIN marketplace.order_items oi ON oi.order_id = o.id
     WHERE o.id = $1::uuid AND oi.id = $2::uuid
       AND o.customer_profile_id = $3::uuid
       AND o.buyer_user_id = $4::uuid
     LIMIT 1`,
    [orderId, orderItemId, profileId, userId],
  );

  if (!result.rows.length) {
    throw new MarketplaceProductReviewError(
      "Order or order item not found.",
      "ORDER_NOT_FOUND",
    );
  }

  const row = result.rows[0] as Record<string, unknown>;
  return {
    orderId: String(row.order_id),
    orderItemId: String(row.order_item_id),
    listingId: String(row.listing_id),
    sellerTenantId: String(row.seller_tenant_id),
    orderStatus: String(row.order_status),
    metadata: (row.metadata ?? {}) as Record<string, unknown>,
    profileId,
  };
}

function assertReviewEligibility(ctx: OrderItemContext): void {
  if (ctx.orderStatus !== "paid") {
    throw new MarketplaceProductReviewError(
      "Only paid orders can be reviewed.",
      "REVIEW_NOT_ELIGIBLE",
      { orderStatus: ctx.orderStatus },
    );
  }

  if (!isItemReviewableFromMetadata(ctx.metadata)) {
    throw new MarketplaceProductReviewError(
      "This product cannot be reviewed on the marketplace.",
      "ITEM_NOT_REVIEWABLE",
    );
  }
}

export class MarketplaceProductReviewService {
  async createReview(
    userId: string,
    orderId: string,
    orderItemId: string,
    body: Record<string, unknown>,
  ): Promise<{ review: BuyerProductReviewResponse }> {
    const oid = parseUuid(orderId, "orderId");
    const itemId = parseUuid(orderItemId, "orderItemId");
    const rating = parseRating(body.rating);
    const title = parseOptionalText(body.title, "title", 200);
    const reviewBody = parseOptionalText(body.body ?? body.review, "body", 4000);

    const ctx = await loadOrderItemContext(userId, oid, itemId);
    assertReviewEligibility(ctx);
    await assertSellerShipmentDelivered(ctx.orderId, ctx.sellerTenantId);

    const existing = await postgresService.query(
      `SELECT id::text FROM marketplace.product_reviews
       WHERE order_item_id = $1::uuid AND customer_profile_id = $2::uuid
       LIMIT 1`,
      [itemId, ctx.profileId],
    );
    if (existing.rows.length) {
      throw new MarketplaceProductReviewError(
        "You have already reviewed this order item.",
        "DUPLICATE_REVIEW",
      );
    }

    const insert = await postgresService.query(
      `INSERT INTO marketplace.product_reviews (
         order_id, order_item_id, buyer_user_id, customer_profile_id,
         listing_id, seller_tenant_id, rating, title, body, status,
         is_verified_purchase
       ) VALUES (
         $1::uuid, $2::uuid, $3::uuid, $4::uuid,
         $5::uuid, $6::uuid, $7, $8, $9, 'pending', true
       )
       RETURNING id::text`,
      [
        ctx.orderId,
        ctx.orderItemId,
        userId,
        ctx.profileId,
        ctx.listingId,
        ctx.sellerTenantId,
        rating,
        title,
        reviewBody,
      ],
    );

    const review = await loadReviewById(String(insert.rows[0].id));
    if (!review) {
      throw new MarketplaceProductReviewError("Review could not be loaded.", "INTERNAL");
    }

    if (await isSupplierSellerTenantId(ctx.sellerTenantId)) {
      emitSupplierReviewSubmittedWebhook({
        reviewId: review.id,
        orderId: ctx.orderId,
        orderItemId: ctx.orderItemId,
        listingId: ctx.listingId,
        sellerTenantId: ctx.sellerTenantId,
        rating,
      });
      recordSupplierAnalyticsEvent({
        sellerTenantId: ctx.sellerTenantId,
        listingId: ctx.listingId,
        eventType: "review_submitted",
        customerProfileId: ctx.profileId,
        orderId: ctx.orderId,
        orderItemId: ctx.orderItemId,
        metadata: { rating },
      });
    }

    return { review: toBuyerResponse(review) };
  }

  async listMyReviews(
    userId: string,
    opts: { limit?: string | null; offset?: string | null },
  ): Promise<{ reviews: BuyerProductReviewResponse[] }> {
    await getProfileIdForUser(userId);
    const limit = Math.min(Math.max(Number(opts.limit ?? 50) || 50, 1), 100);
    const offset = Math.max(Number(opts.offset ?? 0) || 0, 0);

    const result = await postgresService.query(
      `SELECT ${REVIEW_SELECT}
       FROM marketplace.product_reviews pr
       JOIN marketplace.customer_profiles cp ON cp.id = pr.customer_profile_id
       JOIN auth.users u ON u.id = pr.buyer_user_id
       WHERE pr.buyer_user_id = $1::uuid
       ORDER BY pr.created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset],
    );

    return {
      reviews: result.rows.map((row) =>
        toBuyerResponse(mapReviewRow(row as Record<string, unknown>))
      ),
    };
  }

  async updateReview(
    userId: string,
    reviewId: string,
    body: Record<string, unknown>,
  ): Promise<{ review: BuyerProductReviewResponse }> {
    const id = parseUuid(reviewId, "reviewId");
    const row = await loadReviewById(id);
    if (!row || row.buyer_user_id !== userId) {
      throw new MarketplaceProductReviewError("Review not found.", "REVIEW_NOT_FOUND");
    }
    if (row.status === "hidden") {
      throw new MarketplaceProductReviewError(
        "Hidden reviews cannot be edited.",
        "REVIEW_NOT_EDITABLE",
      );
    }

    const rating = body.rating != null ? parseRating(body.rating) : row.rating;
    const title = body.title !== undefined
      ? parseOptionalText(body.title, "title", 200)
      : row.title;
    const reviewBody = body.body !== undefined || body.review !== undefined
      ? parseOptionalText(body.body ?? body.review, "body", 4000)
      : row.body;

    const nextStatus: ReviewStatus = row.status === "published" ? "pending" : row.status;

    await postgresService.query(
      `UPDATE marketplace.product_reviews
       SET rating = $2, title = $3, body = $4, status = $5,
           published_at = CASE WHEN $5 = 'pending' THEN NULL ELSE published_at END,
           updated_at = now()
       WHERE id = $1::uuid`,
      [id, rating, title, reviewBody, nextStatus],
    );

    const updated = await loadReviewById(id);
    if (!updated) {
      throw new MarketplaceProductReviewError("Review not found.", "REVIEW_NOT_FOUND");
    }
    return { review: toBuyerResponse(updated) };
  }

  async hideReview(
    userId: string,
    reviewId: string,
  ): Promise<{ review: BuyerProductReviewResponse }> {
    const id = parseUuid(reviewId, "reviewId");
    const row = await loadReviewById(id);
    if (!row || row.buyer_user_id !== userId) {
      throw new MarketplaceProductReviewError("Review not found.", "REVIEW_NOT_FOUND");
    }

    await postgresService.query(
      `UPDATE marketplace.product_reviews
       SET status = 'hidden', published_at = NULL, updated_at = now()
       WHERE id = $1::uuid`,
      [id],
    );

    const updated = await loadReviewById(id);
    if (!updated) {
      throw new MarketplaceProductReviewError("Review not found.", "REVIEW_NOT_FOUND");
    }
    return { review: toBuyerResponse(updated) };
  }

  async upsertVote(
    userId: string,
    reviewId: string,
    body: Record<string, unknown>,
  ): Promise<{ voteType: ReviewVoteType }> {
    const id = parseUuid(reviewId, "reviewId");
    const voteType = String(body.voteType ?? body.vote_type ?? "helpful").trim();
    if (voteType !== "helpful" && voteType !== "not_helpful") {
      throw new MarketplaceProductReviewError(
        "voteType must be helpful or not_helpful.",
        "INVALID_VOTE_TYPE",
      );
    }

    const review = await postgresService.query(
      `SELECT status FROM marketplace.product_reviews WHERE id = $1::uuid`,
      [id],
    );
    if (!review.rows.length) {
      throw new MarketplaceProductReviewError("Review not found.", "REVIEW_NOT_FOUND");
    }
    const status = String((review.rows[0] as Record<string, unknown>).status);
    if (status !== "published") {
      throw new MarketplaceProductReviewError(
        "Votes are only allowed on published reviews.",
        "REVIEW_NOT_VOTABLE",
      );
    }

    await postgresService.query(
      `INSERT INTO marketplace.review_votes (review_id, user_id, vote_type)
       VALUES ($1::uuid, $2::uuid, $3)
       ON CONFLICT (review_id, user_id)
       DO UPDATE SET vote_type = EXCLUDED.vote_type`,
      [id, userId, voteType],
    );

    return { voteType: voteType as ReviewVoteType };
  }

  async removeVote(userId: string, reviewId: string): Promise<{ removed: boolean }> {
    const id = parseUuid(reviewId, "reviewId");
    const result = await postgresService.query(
      `DELETE FROM marketplace.review_votes
       WHERE review_id = $1::uuid AND user_id = $2::uuid`,
      [id, userId],
    );
    return { removed: (result.rowCount ?? 0) > 0 };
  }

  async getReviewEligibility(
    userId: string,
    orderId: string,
    orderItemId: string,
  ): Promise<{ eligible: boolean; reason?: string }> {
    try {
      const oid = parseUuid(orderId, "orderId");
      const itemId = parseUuid(orderItemId, "orderItemId");
      const ctx = await loadOrderItemContext(userId, oid, itemId);
      assertReviewEligibility(ctx);
      await assertSellerShipmentDelivered(ctx.orderId, ctx.sellerTenantId);
      const existing = await postgresService.query(
        `SELECT id::text FROM marketplace.product_reviews
         WHERE order_item_id = $1::uuid AND customer_profile_id = $2::uuid
         LIMIT 1`,
        [itemId, ctx.profileId],
      );
      if (existing.rows.length) {
        return { eligible: false, reason: "already_reviewed" };
      }
      return { eligible: true };
    } catch (err) {
      if (err instanceof MarketplaceProductReviewError) {
        return { eligible: false, reason: err.code };
      }
      throw err;
    }
  }
}

let cachedService: MarketplaceProductReviewService | null = null;

export function marketplaceProductReviewService(): MarketplaceProductReviewService {
  if (!cachedService) cachedService = new MarketplaceProductReviewService();
  return cachedService;
}

export function _resetMarketplaceProductReviewServiceForTests(): void {
  cachedService = null;
}
