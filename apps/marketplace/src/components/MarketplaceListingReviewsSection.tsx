"use client";

import { useEffect, useState } from "react";
import {
  Alert,
  AlertDescription,
  Badge,
  Card,
  CardContent,
  StarRating,
  Stack,
} from "@mediloop/ui";
import { getMediloopApiBase } from "@/lib/publicAppUrls";

type PublicReview = {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  verifiedPurchase: boolean;
  submittedAt: string;
  publishedAt: string | null;
  reviewerAlias: string;
  helpfulCount: number;
};

type RatingSummary = {
  averageRating: number | null;
  ratingCount: number;
  ratingDistribution: Record<string, number>;
};

type Props = { listingId: string };

export function MarketplaceListingReviewsSection({ listingId }: Props) {
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [summary, setSummary] = useState<RatingSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const base = getMediloopApiBase();
    const encoded = encodeURIComponent(listingId);

    Promise.all([
      fetch(`${base}/api/public/marketplace/listings/${encoded}/rating-summary`),
      fetch(`${base}/api/public/marketplace/listings/${encoded}/reviews?limit=20`),
    ])
      .then(async ([summaryRes, reviewsRes]) => {
        if (!summaryRes.ok || !reviewsRes.ok) {
          setError("Reviews are temporarily unavailable.");
          return;
        }
        const summaryJson = (await summaryRes.json()) as RatingSummary;
        const reviewsJson = (await reviewsRes.json()) as { reviews: PublicReview[] };
        setSummary(summaryJson);
        setReviews(reviewsJson.reviews ?? []);
      })
      .catch(() => setError("Reviews are temporarily unavailable."));
  }, [listingId]);

  if (error) {
    return (
      <Alert variant="error">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  return (
    <Stack gap={6} data-testid="marketplace-listing-reviews">
      {summary && summary.ratingCount > 0 ? (
        <Card className="bg-muted/30">
          <CardContent className="pt-6 text-sm text-gray-700">
            <p className="font-medium text-gray-900">
              {summary.averageRating?.toFixed(1)} / 5 · {summary.ratingCount} review
              {summary.ratingCount === 1 ? "" : "s"}
            </p>
            <ul className="mt-2 flex flex-wrap gap-2 text-xs text-gray-600">
              {[5, 4, 3, 2, 1].map((star) => (
                <li key={star}>
                  {star}★: {summary.ratingDistribution[String(star)] ?? 0}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-gray-500">No published reviews yet.</p>
      )}

      <ul className="space-y-4">
        {reviews.map((review) => (
          <li key={review.id}>
            <Card>
              <CardContent className="pt-6 text-sm text-gray-700">
                <div className="flex items-center justify-between gap-2">
                  <StarRating value={review.rating} />
                  <span className="text-xs text-gray-500">{review.reviewerAlias}</span>
                </div>
                {review.verifiedPurchase ? (
                  <Badge variant="secondary" className="mt-1">
                    Verified purchase
                  </Badge>
                ) : null}
                {review.title ? (
                  <p className="mt-2 font-medium text-gray-900">{review.title}</p>
                ) : null}
                {review.body ? <p className="mt-1">{review.body}</p> : null}
                {review.helpfulCount > 0 ? (
                  <p className="mt-2 text-xs text-gray-500">
                    {review.helpfulCount} found this helpful
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </Stack>
  );
}
