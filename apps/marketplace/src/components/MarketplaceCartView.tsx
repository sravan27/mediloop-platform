"use client";

import Link from "next/link";
import {
  Alert,
  AlertDescription,
  Button,
  formatEuroPrice,
  ShoppingCartFooter,
  ShoppingCartPreview,
  type ShoppingCartLine,
} from "@mediloop/ui";
import { MarketplaceCartCheckoutButton } from "@/components/MarketplaceCartCheckoutButton";
import { useMarketplaceCart } from "@/context/MarketplaceCartContext";

function toCartLines(
  items: ReturnType<typeof useMarketplaceCart>["items"],
): ShoppingCartLine[] {
  return items.map((item) => ({
    id: item.id,
    name: item.name,
    price: item.price,
    quantity: item.quantity,
    imageUrl: item.imageUrl,
    category: item.category,
  }));
}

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

  const topContent =
    mergeNotice != null ? (
      <Alert variant="warning" className="m-4 mb-0" data-testid="marketplace-cart-merge-notice">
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
    ) : null;

  return (
    <ShoppingCartPreview
      items={toCartLines(items)}
      onUpdateQuantity={updateQuantity}
      onRemoveItem={removeItem}
      formatPrice={formatEuroPrice}
      sectionTitle="Your Cart"
      emptyTitle="Your cart is empty"
      emptyDescription="Browse eligible OTC and parapharmacy listings to add items."
      emptyActionLabel="Browse products"
      onEmptyAction={() => {
        window.location.href = "/products";
      }}
      topContent={topContent}
      data-testid="marketplace-cart-panel"
      footer={
        items.length > 0 ? (
          <ShoppingCartFooter
            totalLabel="Estimated total"
            totalFormatted={formatEuroPrice(total)}
            note={
              totalsAreEstimate
                ? "Subtotal is an estimate; checkout re-prices server-side before payment. Sign in to create an order, then pay securely with Stripe Checkout."
                : "Sign in to create an order, then pay securely with Stripe Checkout."
            }
          >
            <MarketplaceCartCheckoutButton />
            <Button type="button" variant="outline" className="w-full" size="lg" onClick={clearCart}>
              Clear cart
            </Button>
            <Button variant="outline" className="w-full" size="lg" asChild>
              <Link href="/products">Continue shopping</Link>
            </Button>
          </ShoppingCartFooter>
        ) : undefined
      }
    />
  );
}
