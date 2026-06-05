"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Alert,
  AlertDescription,
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Stack,
  Textarea,
} from "@mediloop/ui";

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
  const [rating, setRating] = useState("5");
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
        body: JSON.stringify({
          rating: Number(rating),
          title: title || undefined,
          body: body || undefined,
        }),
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
    <form onSubmit={onSubmit} data-testid="marketplace-write-review-form">
      <Stack gap={4}>
        <p className="text-sm text-gray-600">
          Reviewing: <span className="font-medium text-gray-900">{displayName}</span>
        </p>
        <Alert variant="info">
          <AlertDescription>
            Reviews are verified purchases and appear after moderation (pending by default).
          </AlertDescription>
        </Alert>

        <div className="space-y-2">
          <Label htmlFor="review-rating">Rating</Label>
          <Select value={rating} onValueChange={setRating}>
            <SelectTrigger id="review-rating" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[5, 4, 3, 2, 1].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n} stars
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="review-title">Title (optional)</Label>
          <Input
            id="review-title"
            type="text"
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="review-body">Review (optional)</Label>
          <Textarea
            id="review-body"
            rows={4}
            maxLength={4000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </div>

        {error ? (
          <Alert variant="error">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <Button type="submit" disabled={submitting}>
          {submitting ? "Submitting…" : "Submit review"}
        </Button>
      </Stack>
    </form>
  );
}
