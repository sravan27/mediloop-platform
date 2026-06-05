"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, AlertDescription, Button } from "@mediloop/ui";

export function MarketplaceCartCheckoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCheckout() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/marketplace/checkout", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Checkout failed");
        return;
      }
      const order = data.order as Record<string, unknown> | undefined;
      const orderId = order?.id;
      if (typeof orderId !== "string") {
        setError("Order was not created");
        return;
      }
      router.push(`/account/orders/${orderId}`);
    } catch {
      setError("Checkout failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full">
      <Button
        type="button"
        className="w-full"
        size="lg"
        onClick={handleCheckout}
        disabled={loading}
        data-testid="marketplace-cart-checkout-button"
      >
        {loading ? "Creating order…" : "Proceed to checkout"}
      </Button>
      {error ? (
        <Alert variant="error" className="mt-2" data-testid="marketplace-cart-checkout-error">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
