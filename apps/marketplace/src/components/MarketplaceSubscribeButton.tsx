"use client";

import { useState } from "react";
import { Alert, AlertDescription, Button, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@mediloop/ui";

type MarketplaceSubscribeButtonProps = {
  listingId: string;
  quantity?: number;
  className?: string;
};

export function MarketplaceSubscribeButton({
  listingId,
  quantity = 1,
  className,
}: MarketplaceSubscribeButtonProps) {
  const [frequency, setFrequency] = useState("monthly");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSubscribe() {
    setLoading(true);
    setError(null);
    setSuccess(false);
    try {
      const res = await fetch("/api/marketplace/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [{ listingId, quantity }],
          frequency,
          intervalCount: 1,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not create subscription");
        return;
      }
      setSuccess(true);
      const id = typeof data.id === "string" ? data.id : null;
      if (id) {
        window.location.href = `/account/subscriptions/${id}`;
      }
    } catch {
      setError("Could not create subscription");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={className} data-testid="marketplace-subscribe-button">
      <div className="space-y-2">
        <Label htmlFor="subscribe-frequency">Auto-replenish</Label>
        <Select value={frequency} onValueChange={setFrequency}>
          <SelectTrigger id="subscribe-frequency" className="w-full">
            <SelectValue placeholder="Frequency" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="weekly">Weekly</SelectItem>
            <SelectItem value="monthly">Monthly</SelectItem>
            <SelectItem value="quarterly">Quarterly</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Button
        type="button"
        variant="outline"
        className="mt-3 w-full"
        disabled={loading}
        onClick={handleSubscribe}
      >
        {loading ? "Creating subscription…" : "Subscribe / Auto-replenish"}
      </Button>
      <p className="mt-2 text-xs text-muted-foreground">
        Creates a repeat order reminder. You complete checkout manually each cycle — no automatic charges.
      </p>
      {error ? (
        <Alert variant="error" className="mt-3">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {success ? (
        <Alert variant="success" className="mt-3">
          <AlertDescription>Subscription created. Redirecting…</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
