/**
 * PR-14 — Superadmin marketplace review moderation.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import type { AdminProductReviewResponse, ReviewStatus } from "../types/productReview.ts";
import { formatReviewerAlias } from "../types/productReview.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class AdminMarketplaceReviewError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = "AdminMarketplaceReviewError";
  }
}

function parseUuid(id: string): string {
  const trimmed = id.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new AdminMarketplaceReviewError("reviewId must be a UUID.", "invalid_id");
  }
  return trimmed;
}

function toAdminResponse(row: Record<string, unknown>): AdminProductReviewResponse {
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    orderItemId: String(row.order_item_id),
    listingId: String(row.listing_id),
    buyerUserId: String(row.buyer_user_id),
    customerProfileId: String(row.customer_profile_id),
    sellerTenantId: String(row.seller_tenant_id),
    rating: Number(row.rating),
    title: row.title == null ? null : String(row.title),
    body: row.body == null ? null : String(row.body),
    status: String(row.status) as ReviewStatus,
    isVerifiedPurchase: Boolean(row.is_verified_purchase),
    submittedAt: String(row.submitted_at),
    publishedAt: row.published_at == null ? null : String(row.published_at),
    rejectedAt: row.rejected_at == null ? null : String(row.rejected_at),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    displayName: formatReviewerAlias(
      row.display_name == null ? null : String(row.display_name),
      row.full_name == null ? null : String(row.full_name),
    ),
  };
}

const ADMIN_SELECT = `
  pr.id::text, pr.order_id::text, pr.order_item_id::text, pr.listing_id::text,
  pr.buyer_user_id::text, pr.customer_profile_id::text, pr.seller_tenant_id::text,
  pr.rating, pr.title, pr.body, pr.status, pr.is_verified_purchase,
  pr.submitted_at::text, pr.published_at::text, pr.rejected_at::text,
  pr.created_at::text, pr.updated_at::text,
  cp.display_name, u.full_name
`;

export class AdminMarketplaceReviewService {
  async listReviews(opts: {
    status?: string | null;
    limit?: string | null;
    offset?: string | null;
  }): Promise<{ reviews: AdminProductReviewResponse[] }> {
    const limit = Math.min(Math.max(Number(opts.limit ?? 50) || 50, 1), 100);
    const offset = Math.max(Number(opts.offset ?? 0) || 0, 0);
    const status = opts.status?.trim();
    const params: unknown[] = [limit, offset];
    let statusClause = "";
    if (status && status !== "all") {
      statusClause = "WHERE pr.status = $3";
      params.push(status);
    }

    const result = await postgresService.query(
      `SELECT ${ADMIN_SELECT}
       FROM marketplace.product_reviews pr
       JOIN marketplace.customer_profiles cp ON cp.id = pr.customer_profile_id
       JOIN auth.users u ON u.id = pr.buyer_user_id
       ${statusClause}
       ORDER BY pr.submitted_at DESC
       LIMIT $1 OFFSET $2`,
      params,
    );

    return {
      reviews: result.rows.map((row) =>
        toAdminResponse(row as Record<string, unknown>)
      ),
    };
  }

  private async transition(
    reviewId: string,
    status: ReviewStatus,
  ): Promise<{ review: AdminProductReviewResponse }> {
    const id = parseUuid(reviewId);
    const result = await postgresService.query(
      `UPDATE marketplace.product_reviews
       SET status = $2,
           published_at = CASE WHEN $2 = 'published' THEN COALESCE(published_at, now()) ELSE NULL END,
           rejected_at = CASE WHEN $2 = 'rejected' THEN COALESCE(rejected_at, now()) ELSE rejected_at END,
           updated_at = now()
       WHERE id = $1::uuid
       RETURNING id::text`,
      [id, status],
    );
    if (!result.rows.length) {
      throw new AdminMarketplaceReviewError("Review not found.", "REVIEW_NOT_FOUND");
    }

    const loaded = await postgresService.query(
      `SELECT ${ADMIN_SELECT}
       FROM marketplace.product_reviews pr
       JOIN marketplace.customer_profiles cp ON cp.id = pr.customer_profile_id
       JOIN auth.users u ON u.id = pr.buyer_user_id
       WHERE pr.id = $1::uuid`,
      [id],
    );
    return {
      review: toAdminResponse(loaded.rows[0] as Record<string, unknown>),
    };
  }

  publish(reviewId: string) {
    return this.transition(reviewId, "published");
  }

  reject(reviewId: string) {
    return this.transition(reviewId, "rejected");
  }

  hide(reviewId: string) {
    return this.transition(reviewId, "hidden");
  }
}

let cachedAdmin: AdminMarketplaceReviewService | null = null;

export function adminMarketplaceReviewService(): AdminMarketplaceReviewService {
  if (!cachedAdmin) cachedAdmin = new AdminMarketplaceReviewService();
  return cachedAdmin;
}

export function _resetAdminMarketplaceReviewServiceForTests(): void {
  cachedAdmin = null;
}
