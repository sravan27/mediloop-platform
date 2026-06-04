import type { Metadata } from "next";
import { MarketplaceCartView } from "@/components/MarketplaceCartView";

export const metadata: Metadata = {
  title: "Cart",
  description: "Marketplace cart — create an order and pay with Stripe Checkout.",
  alternates: {
    canonical: "/cart",
  },
};

export default function CartPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="text-3xl font-semibold text-gray-900">Cart</h1>
      <p className="mt-3 text-base text-gray-600">
        Marketplace cart state is stored on shop.mediloop.com. Create an order from your cart,
        then pay securely with Stripe Checkout.
      </p>

      <div className="mt-8">
        <MarketplaceCartView />
      </div>
    </main>
  );
}
