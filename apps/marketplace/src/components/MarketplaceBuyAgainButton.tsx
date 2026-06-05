"use client";

import Link from "next/link";
import { useState } from "react";

type Warning = {
  code: string;
  listingId: string;
  message: string;
  requestedQuantity?: number;
  addedQuantity?: number;
};

type Props = {
  orderId: string;
};

export function MarketplaceBuyAgainButton({ orderId }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const [addedCount, setAddedCount] = useState(0);

  async function onBuyAgain() {
    setBusy(true);
    setMessage(null);
    setWarnings([]);
    const res = await fetch(
      `/api/marketplace/orders/${encodeURIComponent(orderId)}/buy-again`,
      { method: "POST" },
    );
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    setBusy(false);

    if (!res.ok) {
      setMessage(String(data.error ?? "Could not add items to cart."));
      return;
    }

    const added = (data.addedItems as unknown[]) ?? [];
    const warns = (data.warnings as Warning[]) ?? [];
    setAddedCount(added.length);
    setWarnings(warns);
    if (added.length === 0) {
      setMessage("No items could be added to your cart.");
    } else {
      setMessage(
        `${added.length} item(s) added to your cart.${warns.length ? " Some items had warnings." : ""}`,
      );
    }
  }

  return (
    <div className="mt-4 space-y-3" data-testid="marketplace-buy-again">
      <button
        type="button"
        disabled={busy}
        onClick={onBuyAgain}
        className="rounded-lg border border-ml-teal-600 px-4 py-2 text-sm font-medium text-ml-teal-700 hover:bg-ml-teal-50 disabled:opacity-60"
      >
        {busy ? "Adding to cart…" : "Buy again"}
      </button>
      {message ? <p className="text-sm text-gray-700">{message}</p> : null}
      {warnings.length > 0 ? (
        <ul className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          {warnings.map((w, i) => (
            <li key={`${w.listingId}-${i}`}>
              {w.message}
              {w.code === "QUANTITY_CAPPED" && w.addedQuantity != null
                ? ` (added ${w.addedQuantity} of ${w.requestedQuantity ?? "?"})`
                : ""}
            </li>
          ))}
        </ul>
      ) : null}
      {addedCount > 0 ? (
        <Link href="/cart" className="inline-block text-sm text-ml-teal-700 underline">
          View cart
        </Link>
      ) : null}
    </div>
  );
}
