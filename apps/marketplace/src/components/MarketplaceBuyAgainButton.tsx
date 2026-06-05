"use client";

import { useState } from "react";
import {
  Alert,
  AlertDescription,
  Button,
} from "@mediloop/ui";
import { useMarketplaceCartDrawer } from "@/context/MarketplaceCartDrawerContext";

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
  const { openCart } = useMarketplaceCartDrawer();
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
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={onBuyAgain}
      >
        {busy ? "Adding to cart…" : "Buy again"}
      </Button>
      {message ? <p className="text-sm text-gray-700">{message}</p> : null}
      {warnings.length > 0 ? (
        <Alert variant="warning">
          <AlertDescription>
            <ul className="space-y-1 text-xs">
              {warnings.map((w, i) => (
                <li key={`${w.listingId}-${i}`}>
                  {w.message}
                  {w.code === "QUANTITY_CAPPED" && w.addedQuantity != null
                    ? ` (added ${w.addedQuantity} of ${w.requestedQuantity ?? "?"})`
                    : ""}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}
      {addedCount > 0 ? (
        <Button variant="link" type="button" className="h-auto p-0" onClick={openCart}>
          View cart
        </Button>
      ) : null}
    </div>
  );
}
