"use client";

import { useState } from "react";

type Props = {
  orderId: string;
  subtotalAmount: number;
  shippingCountry?: string;
  shippingPostalCode?: string;
  shippingCity?: string;
  initialDeliveryMethod?: string | null;
  initialDeliveryFeeAmount?: number;
};

const METHODS = [
  { value: "pickup", label: "Pickup (free)" },
  { value: "local_delivery", label: "Local delivery" },
  { value: "carrier_delivery", label: "Carrier delivery" },
] as const;

export function MarketplaceDeliveryQuotePanel({
  orderId,
  subtotalAmount,
  shippingCountry = "LU",
  shippingPostalCode = "",
  shippingCity = "",
  initialDeliveryMethod,
  initialDeliveryFeeAmount = 0,
}: Props) {
  const [method, setMethod] = useState(initialDeliveryMethod ?? "carrier_delivery");
  const [feeAmount, setFeeAmount] = useState(initialDeliveryFeeAmount);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quoted, setQuoted] = useState(Boolean(initialDeliveryMethod));

  async function requestQuote() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/marketplace/delivery/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          deliveryMethod: method,
          shippingAddress: {
            country: shippingCountry,
            postalCode: shippingPostalCode || "1234",
            city: shippingCity || "City",
          },
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Quote failed");
        return;
      }
      setFeeAmount(Number(data.deliveryFeeAmount ?? 0));
      setQuoted(true);
    } catch {
      setError("Quote failed");
    } finally {
      setLoading(false);
    }
  }

  const total = subtotalAmount + feeAmount;

  return (
    <div className="mt-6 rounded-lg border border-gray-200 bg-white p-4 text-sm">
      <p className="font-medium text-gray-900">Delivery</p>
      <div className="mt-3 space-y-2">
        {METHODS.map((m) => (
          <label key={m.value} className="flex items-center gap-2">
            <input
              type="radio"
              name="delivery-method"
              value={m.value}
              checked={method === m.value}
              onChange={() => {
                setMethod(m.value);
                setQuoted(false);
              }}
            />
            {m.label}
          </label>
        ))}
      </div>
      <button
        type="button"
        onClick={requestQuote}
        disabled={loading}
        className="mt-4 rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:opacity-50"
      >
        {loading ? "Calculating…" : "Get delivery quote"}
      </button>
      {quoted ? (
        <p className="mt-3 text-gray-700">
          Delivery fee: €{(feeAmount / 100).toFixed(2)} · Total: €{(total / 100).toFixed(2)}
        </p>
      ) : null}
      {error ? <p className="mt-2 text-red-600">{error}</p> : null}
    </div>
  );
}
