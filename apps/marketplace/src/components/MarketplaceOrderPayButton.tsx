"use client";

import { useState } from "react";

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
      <button
        type="button"
        onClick={handlePay}
        disabled={disabled || loading}
        className="rounded-lg bg-ml-teal-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        data-testid="marketplace-order-pay-button"
      >
        {loading ? "Redirecting…" : "Pay with Stripe"}
      </button>
      {error ? (
        <p className="mt-2 text-sm text-red-600" data-testid="marketplace-order-pay-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
