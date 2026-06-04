"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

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
    <div>
      <button
        type="button"
        onClick={handleCheckout}
        disabled={loading}
        className="rounded-lg bg-ml-teal-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        data-testid="marketplace-cart-checkout-button"
      >
        {loading ? "Creating order…" : "Proceed to checkout"}
      </button>
      {error ? (
        <p className="mt-2 text-sm text-red-600" data-testid="marketplace-cart-checkout-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
