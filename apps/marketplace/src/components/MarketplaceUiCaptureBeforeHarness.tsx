"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

function Frame({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-2xl rounded-lg border bg-white p-6 shadow-sm">
      <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</p>
      {children}
    </section>
  );
}

export function MarketplaceUiCaptureBeforeHarness() {
  const [rating] = useState(5);

  useEffect(() => {
    window.localStorage.setItem(
      "mediloop_marketplace_cart_v1",
      JSON.stringify([
        {
          id: "live-otc-1",
          listingId: "live-otc-1",
          name: "Vitamin C 1000mg",
          price: 9.99,
          quantity: 2,
          category: "Wellness",
        },
        {
          id: "live-otc-2",
          listingId: "live-otc-2",
          name: "Omega-3 capsules",
          price: 14.5,
          quantity: 1,
          category: "Wellness",
        },
      ]),
    );
  }, []);

  return (
    <div className="space-y-8 bg-slate-50 px-6 py-10">
      <Frame id="capture-reviews-section" title="Product detail — Reviews tab (before)">
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
          <p className="font-medium text-gray-900">4.3 / 5 · 12 reviews</p>
        </div>
        <ul className="mt-4 space-y-4">
          <li className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-700">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-gray-900">★★★★★</span>
              <span className="text-xs text-gray-500">Verified buyer</span>
            </div>
            <span className="mt-1 inline-block rounded bg-ml-teal-50 px-2 py-0.5 text-xs text-ml-teal-800">
              Verified purchase
            </span>
            <p className="mt-2 font-medium text-gray-900">Great quality</p>
            <p className="mt-1">Fast delivery and exactly as described.</p>
          </li>
        </ul>
      </Frame>

      <Frame id="capture-saved-products" title="Saved products (before)">
        <h1 className="text-2xl font-semibold text-gray-900">Saved products</h1>
        <section className="mt-8 rounded-lg border border-gray-200 bg-white p-4">
          <h2 className="font-medium text-gray-900">Favourites</h2>
          <ul className="mt-3 divide-y divide-gray-100">
            <li className="flex flex-col gap-2 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium text-gray-900">Vitamin C 1000mg</p>
                <p className="text-gray-600">€9.99</p>
              </div>
              <div className="flex gap-3">
                <button type="button" className="text-ml-teal-700 underline">Add to cart</button>
                <button type="button" className="text-gray-600 underline">Remove</button>
              </div>
            </li>
          </ul>
        </section>
      </Frame>

      <Frame id="capture-cart" title="Cart — header drawer (before)">
        <header className="border-b border-gray-200 bg-white">
          <div className="flex items-center justify-between px-4 py-3 text-sm">
            <span className="font-medium text-ml-teal-600">Mediloop Marketplace</span>
            <nav className="flex items-center gap-3 text-gray-600">
              <span>Products</span>
              <span>Categories</span>
              <span className="rounded border px-2 py-1">Cart</span>
            </nav>
          </div>
        </header>
        <div className="relative min-h-[280px] bg-gray-50 p-6 text-sm text-gray-500">
          Catalog page
          <aside className="absolute bottom-4 right-4 top-4 w-72 rounded-lg border border-gray-200 bg-white p-4 shadow-xl">
            <p className="font-medium text-gray-900">Cart page (full route)</p>
            <p className="mt-3 text-sm text-gray-700">Vitamin C 1000mg · €9.99</p>
            <button type="button" className="mt-4 rounded-lg bg-ml-teal-600 px-4 py-2 text-sm text-white">
              Proceed to checkout
            </button>
          </aside>
        </div>
      </Frame>

      <Frame id="capture-order-buy-again" title="Order detail — Buy again (before)">
        <h1 className="text-2xl font-semibold text-gray-900">Order summary</h1>
        <button
          type="button"
          className="mt-4 rounded-lg border border-ml-teal-600 px-4 py-2 text-sm font-medium text-ml-teal-700 hover:bg-ml-teal-50"
        >
          Buy again
        </button>
        <ul className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <li>One item is no longer available in the requested quantity.</li>
        </ul>
        <Link href="/cart" className="mt-2 inline-block text-sm text-ml-teal-700 underline">
          View cart
        </Link>
      </Frame>

      <Frame id="capture-return-request" title="Return request flow (before)">
        <h1 className="text-2xl font-semibold text-gray-900">Request a return</h1>
        <form className="mt-6 space-y-4">
          <div>
            <label htmlFor="return-item" className="block text-sm font-medium text-gray-700">Item</label>
            <select id="return-item" className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option>Vitamin C 1000mg × 2</option>
            </select>
          </div>
          <div>
            <label htmlFor="return-reason" className="block text-sm font-medium text-gray-700">Reason</label>
            <input id="return-reason" className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          </div>
          <textarea rows={3} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          <button type="button" className="rounded-lg bg-ml-teal-600 px-4 py-2 text-sm font-medium text-white">
            Submit return request
          </button>
        </form>
      </Frame>
    </div>
  );
}
