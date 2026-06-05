"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Props = {
  orderId: string;
  orderItemId: string;
  displayName: string;
};

export function MarketplaceWriteReviewForm({
  orderId,
  orderItemId,
  displayName,
}: Props) {
  const router = useRouter();
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const res = await fetch(
      `/api/marketplace/orders/${encodeURIComponent(orderId)}/items/${encodeURIComponent(orderItemId)}/reviews`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, title: title || undefined, body: body || undefined }),
      },
    );

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    setSubmitting(false);

    if (!res.ok) {
      setError(String(json.error ?? "Could not submit review."));
      return;
    }

    router.push("/account/reviews");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" data-testid="marketplace-write-review-form">
      <p className="text-sm text-gray-600">
        Reviewing: <span className="font-medium text-gray-900">{displayName}</span>
      </p>
      <p className="text-xs text-gray-500">
        Reviews are verified purchases and appear after moderation (pending by default).
      </p>

      <label className="block text-sm text-gray-700">
        Rating
        <select
          value={rating}
          onChange={(e) => setRating(Number(e.target.value))}
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        >
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} stars
            </option>
          ))}
        </select>
      </label>

      <label className="block text-sm text-gray-700">
        Title (optional)
        <input
          type="text"
          maxLength={200}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        />
      </label>

      <label className="block text-sm text-gray-700">
        Review (optional)
        <textarea
          rows={4}
          maxLength={4000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        />
      </label>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <button
        type="submit"
        disabled={submitting}
        className="rounded-lg bg-ml-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-ml-teal-700 disabled:opacity-60"
      >
        {submitting ? "Submitting…" : "Submit review"}
      </button>
    </form>
  );
}
