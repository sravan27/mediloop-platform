import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Cart",
  description: "Marketplace cart placeholder — checkout remains on website during transition.",
  alternates: {
    canonical: "/cart",
  },
};

export default function CartPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="text-3xl font-semibold text-gray-900">Cart</h1>
      <p className="mt-3 text-base text-gray-600">
        Cart and checkout migration is out of scope for this foundation PR. Existing
        website cart flows remain unchanged during UAT.
      </p>

      <div
        className="mt-8 rounded-lg border border-dashed border-gray-300 bg-white p-8 text-sm text-gray-600"
        data-testid="marketplace-cart-placeholder"
      >
        Your cart will appear here once checkout is migrated to the marketplace app.
      </div>

      <Link
        href="/products"
        className="mt-6 inline-flex text-sm text-ml-teal-600 hover:underline"
      >
        Continue browsing products
      </Link>
    </main>
  );
}
