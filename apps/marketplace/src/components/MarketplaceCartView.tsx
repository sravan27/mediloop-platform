"use client";

import Link from "next/link";
import { useMarketplaceCart } from "@/context/MarketplaceCartContext";
import { getWebsiteHomeUrl } from "@/lib/publicAppUrls";

export function MarketplaceCartView() {
  const {
    items,
    total,
    updateQuantity,
    removeItem,
    clearCart,
    totalsAreEstimate,
    mergeNotice,
    clearMergeNotice,
  } = useMarketplaceCart();
  const websiteUrl = getWebsiteHomeUrl();

  if (items.length === 0) {
    return (
      <div
        className="rounded-lg border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-600"
        data-testid="marketplace-cart-empty"
      >
        Your marketplace cart is empty. Browse eligible OTC and parapharmacy listings to add items.
        <div className="mt-4">
          <Link href="/products" className="text-ml-teal-700 underline">
            Browse products
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="marketplace-cart-panel">
      {mergeNotice ? (
        <div
          className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          data-testid="marketplace-cart-merge-notice"
        >
          {mergeNotice}
          <button
            type="button"
            className="ml-3 underline"
            onClick={clearMergeNotice}
          >
            Dismiss
          </button>
        </div>
      ) : null}
      <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-4 p-4">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-gray-900">{item.name}</p>
              {item.category ? <p className="text-xs text-gray-500">{item.category}</p> : null}
              <p className="mt-1 text-sm text-gray-700">€{item.price.toFixed(2)} each</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="rounded border border-gray-300 px-2 py-1 text-sm"
                onClick={() => updateQuantity(item.id, item.quantity - 1)}
              >
                −
              </button>
              <span className="w-8 text-center text-sm">{item.quantity}</span>
              <button
                type="button"
                className="rounded border border-gray-300 px-2 py-1 text-sm"
                onClick={() => updateQuantity(item.id, item.quantity + 1)}
              >
                +
              </button>
            </div>
            <button
              type="button"
              className="text-sm text-red-600 hover:underline"
              onClick={() => removeItem(item.id)}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>

      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <p className="text-lg font-semibold text-gray-900">
          Estimated total: €{total.toFixed(2)}
        </p>
        {totalsAreEstimate ? (
          <p className="mt-1 text-xs text-gray-500">
            Subtotal is an estimate; checkout will re-price server-side in a later release.
          </p>
        ) : null}
        <p className="mt-3 text-sm text-gray-600">
          Checkout and payment are intentionally deferred. The website cart uses a separate domain
          and localStorage scope, so marketplace checkout will ship in a later phase with shared
          cart/checkout APIs.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm"
            onClick={clearCart}
          >
            Clear cart
          </button>
          <a
            href={`${websiteUrl}/products`}
            className="rounded-lg bg-ml-teal-600 px-4 py-2 text-sm font-medium text-white"
          >
            Continue on website (transition)
          </a>
        </div>
      </div>
    </div>
  );
}
