"use client";

import Link from "next/link";
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
} from "@mediloop/ui";
import { MarketplaceCartCheckoutButton } from "@/components/MarketplaceCartCheckoutButton";
import { useMarketplaceCart } from "@/context/MarketplaceCartContext";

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

  if (items.length === 0) {
    return (
      <Card
        className="border-dashed p-10 text-center text-sm text-gray-600"
        data-testid="marketplace-cart-empty"
      >
        <CardContent className="pt-6">
          Your marketplace cart is empty. Browse eligible OTC and parapharmacy listings to add items.
          <div className="mt-4">
            <Button variant="link" asChild>
              <Link href="/products">Browse products</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6" data-testid="marketplace-cart-panel">
      {mergeNotice ? (
        <Alert variant="warning" data-testid="marketplace-cart-merge-notice">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>{mergeNotice}</span>
            <Button
              type="button"
              variant="link"
              className="h-auto p-0"
              onClick={clearMergeNotice}
            >
              Dismiss
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      <Card className="divide-y divide-gray-200 p-0">
        <ul>
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-gray-900">{item.name}</p>
                {item.category ? <p className="text-xs text-gray-500">{item.category}</p> : null}
                <p className="mt-1 text-sm text-gray-700">€{item.price.toFixed(2)} each</p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="px-2"
                  onClick={() => updateQuantity(item.id, item.quantity - 1)}
                >
                  −
                </Button>
                <span className="w-8 text-center text-sm">{item.quantity}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="px-2"
                  onClick={() => updateQuantity(item.id, item.quantity + 1)}
                >
                  +
                </Button>
              </div>
              <Button
                type="button"
                variant="link"
                className="h-auto p-0 text-red-600"
                onClick={() => removeItem(item.id)}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <p className="text-lg font-semibold text-gray-900">
            Estimated total: €{total.toFixed(2)}
          </p>
          {totalsAreEstimate ? (
            <p className="mt-1 text-xs text-gray-500">
              Subtotal is an estimate; checkout re-prices server-side before payment.
            </p>
          ) : null}
          <p className="mt-3 text-sm text-gray-600">
            Sign in to create an order, then pay securely with Stripe Checkout.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <MarketplaceCartCheckoutButton />
            <Button type="button" variant="outline" onClick={clearCart}>
              Clear cart
            </Button>
            <Button variant="outline" asChild>
              <Link href="/products">Continue shopping</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
