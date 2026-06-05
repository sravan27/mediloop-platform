/**
 * PR-14 — Public marketplace review listing and rating summary (no PII).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  formatReviewerAlias,
  type ListingRatingSummaryResponse,
  type PublicProductReviewResponse,
} from "../types/productReview.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class PublicMarketplaceReviewError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = "PublicMarketplaceReviewError";
  }
}

function parseListingId(listingId: string): string {
  const trimmed = listingId.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new PublicMarketplaceReviewError("listingId must be a UUID.", "invalid_id");
  }
  return trimmed;
}

export class PublicMarketplaceReviewService {
  async listPublishedReviews(
    listingId: string,
    opts: { limit?: string | null; offset?: string | null },
  ): Promise<{ reviews: PublicProductReviewResponse[] }> {
    const lid = parseListingId(listingId);
    const limit = Math.min(Math.max(Number(opts.limit ?? 20) || 20, 1), 50);
    const offset = Math.max(Number(opts.offset ?? 0) || 0, 0);

    const result = await postgresService.query(
      `SELECT pr.id::text, pr.rating, pr.title, pr.body, pr.is_verified_purchase,
              pr.submitted_at::text, pr.published_at::text,
              cp.display_name, u.full_name,
              COALESCE(SUM(CASE WHEN rv.vote_type = 'helpful' THEN 1 ELSE 0 END), 0)::int
                AS helpful_count,
              COALESCE(SUM(CASE WHEN rv.vote_type = 'not_helpful' THEN 1 ELSE 0 END), 0)::int
                AS not_helpful_count
       FROM marketplace.product_reviews pr
       JOIN marketplace.customer_profiles cp ON cp.id = pr.customer_profile_id
       JOIN auth.users u ON u.id = pr.buyer_user_id
       LEFT JOIN marketplace.review_votes rv ON rv.review_id = pr.id
       WHERE pr.listing_id = $1::uuid AND pr.status = 'published'
       GROUP BY pr.id, cp.display_name, u.full_name
       ORDER BY pr.published_at DESC NULLS LAST, pr.submitted_at DESC
       LIMIT $2 OFFSET $3`,
      [lid, limit, offset],
    );

    const reviews: PublicProductReviewResponse[] = result.rows.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        id: String(r.id),
        rating: Number(r.rating),
        title: r.title == null ? null : String(r.title),
        body: r.body == null ? null : String(r.body),
        verifiedPurchase: Boolean(r.is_verified_purchase),
        submittedAt: String(r.submitted_at),
        publishedAt: r.published_at == null ? null : String(r.published_at),
        reviewerAlias: formatReviewerAlias(
          r.display_name == null ? null : String(r.display_name),
          r.full_name == null ? null : String(r.full_name),
        ),
        helpfulCount: Number(r.helpful_count ?? 0),
        notHelpfulCount: Number(r.not_helpful_count ?? 0),
      };
    });

    return { reviews };
  }

  async getRatingSummary(listingId: string): Promise<ListingRatingSummaryResponse> {
    const lid = parseListingId(listingId);

    const agg = await postgresService.query(
      `SELECT
         ROUND(AVG(rating)::numeric, 2) AS average_rating,
         COUNT(*)::int AS rating_count,
         COUNT(*) FILTER (WHERE rating = 1)::int AS r1,
         COUNT(*) FILTER (WHERE rating = 2)::int AS r2,
         COUNT(*) FILTER (WHERE rating = 3)::int AS r3,
         COUNT(*) FILTER (WHERE rating = 4)::int AS r4,
         COUNT(*) FILTER (WHERE rating = 5)::int AS r5
       FROM marketplace.product_reviews
       WHERE listing_id = $1::uuid AND status = 'published'`,
      [lid],
    );

    const row = (agg.rows[0] ?? {}) as Record<string, unknown>;
    const count = Number(row.rating_count ?? 0);

    return {
      listingId: lid,
      averageRating: count > 0 ? Number(row.average_rating) : null,
      ratingCount: count,
      ratingDistribution: {
        "1": Number(row.r1 ?? 0),
        "2": Number(row.r2 ?? 0),
        "3": Number(row.r3 ?? 0),
        "4": Number(row.r4 ?? 0),
        "5": Number(row.r5 ?? 0),
      },
    };
  }
}

let cachedPublic: PublicMarketplaceReviewService | null = null;

export function publicMarketplaceReviewService(): PublicMarketplaceReviewService {
  if (!cachedPublic) cachedPublic = new PublicMarketplaceReviewService();
  return cachedPublic;
}

export function _resetPublicMarketplaceReviewServiceForTests(): void {
  cachedPublic = null;
}
