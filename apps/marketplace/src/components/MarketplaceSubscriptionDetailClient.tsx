"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
} from "@mediloop/ui";

type SubscriptionItem = {
  id: string;
  listingId: string;
  quantity: number;
  displayName: string;
  lastUnitPriceAmount: number | null;
  currency: string;
};

export type SubscriptionDetail = {
  id: string;
  status: string;
  frequency: string;
  intervalCount: number;
  nextRunAt: string;
  paymentMode: string;
  items: SubscriptionItem[];
};

export function MarketplaceSubscriptionDetailClient({
  subscription: initial,
}: {
  subscription: SubscriptionDetail;
}) {
  const router = useRouter();
  const [subscription, setSubscription] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);

  async function callAction(action: string) {
    setLoading(action);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/marketplace/subscriptions/${encodeURIComponent(subscription.id)}/${action}`,
        { method: "POST" },
      );
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Action failed");
        return;
      }
      if (action === "run-now" && data.subscription) {
        setSubscription(data.subscription as SubscriptionDetail);
        setMessage("Items were added to your cart. Complete checkout when ready.");
        router.refresh();
        return;
      }
      setSubscription(data as SubscriptionDetail);
      setMessage(`${action.replace("-", " ")} successful`);
      router.refresh();
    } catch {
      setError("Action failed");
    } finally {
      setLoading(null);
    }
  }

  const isTerminal = subscription.status === "cancelled";

  return (
    <div className="space-y-6" data-testid="marketplace-subscription-detail">
      <Card>
        <CardContent className="pt-6 text-sm">
          <dl className="space-y-3">
            <div className="flex justify-between gap-4">
              <dt className="text-gray-500">Status</dt>
              <dd className="font-medium capitalize text-gray-900">{subscription.status}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-500">Frequency</dt>
              <dd className="text-gray-900 capitalize">
                Every {subscription.intervalCount} {subscription.frequency.replace("ly", "")}
                {subscription.intervalCount > 1 ? "s" : ""}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-500">Next run</dt>
              <dd className="text-gray-900">
                {new Date(subscription.nextRunAt).toLocaleString()}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-500">Payment</dt>
              <dd className="text-gray-900">Manual checkout each cycle</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <h2 className="font-medium text-gray-900">Items</h2>
          <ul className="mt-3 divide-y divide-gray-100 text-sm">
            {subscription.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-3 py-3">
                <div>
                  <p className="font-medium text-gray-900">{item.displayName}</p>
                  <p className="text-gray-600">Qty {item.quantity}</p>
                </div>
                {item.lastUnitPriceAmount != null ? (
                  <p className="text-gray-700">
                    €{(item.lastUnitPriceAmount / 100).toFixed(2)}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {message ? (
        <Alert variant="success">
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="error">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {!isTerminal ? (
        <div className="flex flex-wrap gap-3">
          {subscription.status === "active" ? (
            <>
              <Button
                type="button"
                onClick={() => callAction("run-now")}
                disabled={loading != null}
              >
                {loading === "run-now" ? "Running…" : "Run now (add to cart)"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => callAction("pause")}
                disabled={loading != null}
              >
                Pause
              </Button>
            </>
          ) : null}
          {subscription.status === "paused" ? (
            <Button
              type="button"
              onClick={() => callAction("resume")}
              disabled={loading != null}
            >
              Resume
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            className="text-red-600"
            onClick={() => callAction("cancel")}
            disabled={loading != null}
          >
            Cancel subscription
          </Button>
        </div>
      ) : null}

      <Button variant="link" asChild className="h-auto p-0 text-sm">
        <Link href="/account/subscriptions">Back to subscriptions</Link>
      </Button>
    </div>
  );
}
