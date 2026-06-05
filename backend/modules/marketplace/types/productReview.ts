export const REVIEW_STATUSES = [
  "pending",
  "published",
  "rejected",
  "hidden",
] as const;

export type ReviewStatus = typeof REVIEW_STATUSES[number];

export const REVIEW_VOTE_TYPES = ["helpful", "not_helpful"] as const;

export type ReviewVoteType = typeof REVIEW_VOTE_TYPES[number];

export type BuyerProductReviewResponse = {
  id: string;
  orderId: string;
  orderItemId: string;
  listingId: string;
  rating: number;
  title: string | null;
  body: string | null;
  status: ReviewStatus;
  isVerifiedPurchase: boolean;
  submittedAt: string;
  publishedAt: string | null;
  rejectedAt: string | null;
  createdAt: string;
  updatedAt: string;
  displayName: string;
};

export type PublicProductReviewResponse = {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  verifiedPurchase: boolean;
  submittedAt: string;
  publishedAt: string | null;
  reviewerAlias: string;
  helpfulCount: number;
  notHelpfulCount: number;
};

export type ListingRatingSummaryResponse = {
  listingId: string;
  averageRating: number | null;
  ratingCount: number;
  ratingDistribution: Record<string, number>;
};

export type AdminProductReviewResponse = BuyerProductReviewResponse & {
  sellerTenantId: string;
  buyerUserId: string;
  customerProfileId: string;
};

/** Block reviews on prescription-like / non-marketplace items (mirrors return policy). */
export function isItemReviewableFromMetadata(
  metadata: Record<string, unknown>,
): boolean {
  const explicit = metadata.reviewable ?? metadata.isReviewable;
  if (explicit === false) return false;
  if (explicit === true) return true;

  const regulatory = String(
    metadata.regulatoryType ?? metadata.regulatory_type ?? "",
  ).toLowerCase();
  if (
    regulatory.includes("prescription") ||
    metadata.isPrescription === true ||
    metadata.prescriptionRequired === true
  ) {
    return false;
  }

  const displayMode = String(
    metadata.marketplaceDisplayMode ?? metadata.marketplace_display_mode ?? "",
  ).toLowerCase();
  if (displayMode === "reference_only") return false;

  const marketplaceEligible = metadata.isMarketplaceEligible ??
    metadata.is_marketplace_eligible;
  if (marketplaceEligible === false) return false;

  return true;
}

export function formatReviewerAlias(
  displayName: string | null,
  fullName: string | null,
): string {
  const source = (displayName?.trim() || fullName?.trim() || "").trim();
  if (!source) return "Verified buyer";

  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    const word = parts[0];
    return word.length <= 1 ? "Verified buyer" : `${word[0]}***`;
  }

  const first = parts[0];
  const last = parts[parts.length - 1];
  const firstMask = first.length > 0 ? `${first[0]}***` : "";
  const lastInitial = last.length > 0 ? ` ${last[0]}.` : "";
  return `${firstMask}${lastInitial}`.trim() || "Verified buyer";
}
