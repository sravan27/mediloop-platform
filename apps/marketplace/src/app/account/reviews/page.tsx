import Link from "next/link";
import { redirect } from "next/navigation";
import { Button, Card, StarRating } from "@mediloop/ui";
import { getMarketplaceSession } from "@/lib/marketplaceSessionServer";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

export const metadata = { title: "My reviews" };

export default async function MarketplaceMyReviewsPage() {
  const session = await getMarketplaceSession();
  if (!session.authenticated) {
    redirect("/auth/sso-start?returnTo=/account/reviews");
  }

  const res = await marketplaceBackendFetch("/api/marketplace/reviews/mine");
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const reviews = (data.reviews as Array<Record<string, unknown>>) ?? [];

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">My reviews</h1>
      <p className="mt-2 text-sm text-gray-600">
        Reviews you submitted for delivered marketplace purchases.
      </p>

      {reviews.length === 0 ? (
        <p className="mt-8 text-sm text-gray-500">No reviews yet.</p>
      ) : (
        <Card className="mt-8 divide-y divide-gray-200 p-0">
          <ul>
            {reviews.map((review) => (
              <li key={String(review.id)} className="p-4 text-sm text-gray-700">
                <p className="font-medium text-gray-900">
                  <StarRating value={Number(review.rating) || 0} className="mr-1" />
                  {review.title ? ` · ${String(review.title)}` : ""}
                </p>
                <p className="mt-1 text-gray-600">
                  Status: {String(review.status)}
                  {review.isVerifiedPurchase ? " · Verified purchase" : ""}
                </p>
                {review.body ? <p className="mt-2">{String(review.body)}</p> : null}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Button variant="link" asChild className="mt-8 h-auto p-0 text-sm">
        <Link href="/account">Back to account</Link>
      </Button>
    </main>
  );
}
