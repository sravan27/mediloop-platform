"use client";

import { useState } from "react";
import { Alert, AlertDescription, Button } from "@mediloop/ui";

type Props = {
  orderId: string;
  disabled?: boolean;
};

export function MarketplaceOrderPayButton({ orderId, disabled = false }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePay() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/marketplace/orders/${encodeURIComponent(orderId)}/request-payment`,
        { method: "POST", headers: { "Content-Type": "application/json" } },
      );
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Payment request failed");
        return;
      }
      const checkoutUrl = data.checkoutUrl;
      if (typeof checkoutUrl !== "string" || !checkoutUrl) {
        setError("No checkout URL returned");
        return;
      }
      window.location.href = checkoutUrl;
    } catch {
      setError("Payment request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <Button
        type="button"
        onClick={handlePay}
        disabled={disabled || loading}
        data-testid="marketplace-order-pay-button"
      >
        {loading ? "Redirecting…" : "Pay with Stripe"}
      </Button>
      {error ? (
        <Alert variant="error" className="mt-2" data-testid="marketplace-order-pay-error">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
