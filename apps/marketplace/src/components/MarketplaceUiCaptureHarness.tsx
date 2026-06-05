"use client";

import { useEffect } from "react";
import { MarketplaceCartProvider } from "@/context/MarketplaceCartContext";
import {
  MarketplaceCartDrawerProvider,
  useMarketplaceCartDrawer,
} from "@/context/MarketplaceCartDrawerContext";
import { MarketplaceSavedProductsProvider } from "@/context/MarketplaceSavedProductsContext";
import { MarketplaceSiteNav } from "@/components/MarketplaceSiteNav";
import { MarketplaceSavedProductsClient } from "@/components/MarketplaceSavedProductsClient";
import { MarketplaceBuyAgainButton } from "@/components/MarketplaceBuyAgainButton";
import { MarketplaceReturnRequestForm } from "@/components/MarketplaceReturnRequestForm";
import { MarketplaceListingReviewsSection } from "@/components/MarketplaceListingReviewsSection";
import { MARKETPLACE_GUEST_CART_STORAGE_KEY } from "@/context/MarketplaceCartContext";

const CAPTURE_GUEST_CART = [
  {
    listingId: "live-otc-1",
    quantity: 2,
    name: "Vitamin C 1000mg",
    price: 9.99,
    category: "Wellness",
  },
  {
    listingId: "live-otc-2",
    quantity: 1,
    name: "Omega-3 capsules",
    price: 14.5,
    category: "Wellness",
  },
];

if (typeof window !== "undefined") {
  window.localStorage.setItem(
    MARKETPLACE_GUEST_CART_STORAGE_KEY,
    JSON.stringify(CAPTURE_GUEST_CART),
  );
}

function installFetchMocks() {
  const originalFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);

    if (url.includes("/rating-summary")) {
      return new Response(
        JSON.stringify({
          averageRating: 4.3,
          ratingCount: 12,
          ratingDistribution: { "5": 7, "4": 3, "3": 1, "2": 1, "1": 0 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    if (url.includes("/reviews?")) {
      return new Response(
        JSON.stringify({
          reviews: [
            {
              id: "r1",
              rating: 5,
              title: "Great quality",
              body: "Fast delivery and exactly as described.",
              verifiedPurchase: true,
              submittedAt: "2026-05-01T10:00:00Z",
              publishedAt: "2026-05-02T10:00:00Z",
              reviewerAlias: "Verified buyer",
              helpfulCount: 3,
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    if (url.includes("/saved-lists") && url.includes("/items")) {
      const items = url.includes("list-1")
        ? [
            {
              id: "si-1",
              listingId: "live-otc-1",
              displayName: "Vitamin C 1000mg",
              priceLabel: "€9.99",
            },
          ]
        : [
            {
              id: "si-2",
              listingId: "live-otc-2",
              displayName: "Omega-3 capsules",
              priceLabel: "€14.50",
            },
          ];
      return new Response(JSON.stringify({ items }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (url.includes("/saved-lists")) {
      return new Response(JSON.stringify({ lists: [] }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (url.includes("/buy-again")) {
      return new Response(
        JSON.stringify({
          addedItems: [{ listingId: "live-otc-1" }],
          warnings: [
            {
              code: "QUANTITY_CAPPED",
              listingId: "live-otc-2",
              message: "One item is no longer available in the requested quantity.",
              requestedQuantity: 2,
              addedQuantity: 1,
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    if (url.includes("/api/marketplace/cart") && !url.includes("/items") && !url.includes("/merge")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    return originalFetch(input, init);
  };
}

function Frame({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-2xl rounded-lg border bg-white p-6 shadow-sm">
      <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</p>
      {children}
    </section>
  );
}

function CartDrawerCaptureShell() {
  const { openCart } = useMarketplaceCartDrawer();

  useEffect(() => {
    openCart();
  }, [openCart]);

  return (
    <section id="capture-cart" className="overflow-hidden rounded-lg border bg-white shadow-sm">
      <p className="border-b px-4 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
        Cart — header drawer (same pattern as website)
      </p>
      <header className="border-b border-ml-teal-100 bg-white" data-testid="marketplace-site-header">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-6 py-4">
          <div>
            <p className="text-sm font-medium text-primary">Mediloop Marketplace</p>
            <p className="text-xs text-gray-500">shop.mediloop.com</p>
          </div>
          <MarketplaceSiteNav
            session={{ authenticated: false }}
            websiteUrl="https://mediloop.com"
            developersUrl="https://developers.mediloop.com"
            dashboardSignupUrl="https://dashboard.mediloop.com/signup"
          />
        </div>
      </header>
      <div className="px-6 py-16 text-sm text-gray-500">
        Product catalog page content (drawer open on the right)
      </div>
    </section>
  );
}

export function MarketplaceUiCaptureHarness() {
  useEffect(() => {
    installFetchMocks();
  }, []);

  return (
    <MarketplaceCartProvider>
      <MarketplaceSavedProductsProvider>
        <MarketplaceCartDrawerProvider>
          <div className="space-y-8 bg-slate-50 px-6 py-10">
            <Frame id="capture-reviews-section" title="Product detail — Reviews tab">
              <MarketplaceListingReviewsSection listingId="live-otc-1" />
            </Frame>

            <Frame id="capture-saved-products" title="Saved products">
              <h1 className="text-2xl font-semibold text-gray-900">Saved products</h1>
              <p className="mt-2 text-sm text-gray-600">
                Your private wishlists — not shared with sellers or used for ads.
              </p>
              <MarketplaceSavedProductsClient
                initialLists={[
                  { id: "list-1", name: "Favourites", isDefault: true },
                  { id: "list-2", name: "Reorder later", isDefault: false },
                ]}
              />
            </Frame>

            <CartDrawerCaptureShell />

            <Frame id="capture-order-buy-again" title="Order detail — Buy again">
              <h1 className="text-2xl font-semibold text-gray-900">Order summary</h1>
              <p className="mt-2 text-sm text-gray-600">Status: paid · Payment: succeeded</p>
              <div className="mt-4 rounded-lg border border-gray-200 bg-white p-4 text-sm">
                Vitamin C 1000mg × 2 · €19.98
              </div>
              <MarketplaceBuyAgainButton orderId="order-demo-1" />
            </Frame>

            <Frame id="capture-return-request" title="Return request flow">
              <h1 className="text-2xl font-semibold text-gray-900">Request a return</h1>
              <p className="mt-2 text-sm text-gray-600">
                Returns apply to delivered marketplace items only.
              </p>
              <MarketplaceReturnRequestForm
                orderId="order-demo-1"
                items={[
                  { id: "item-1", displayName: "Vitamin C 1000mg", quantity: 2 },
                  { id: "item-2", displayName: "Omega-3 capsules", quantity: 1 },
                ]}
              />
            </Frame>
          </div>
        </MarketplaceCartDrawerProvider>
      </MarketplaceSavedProductsProvider>
    </MarketplaceCartProvider>
  );
}
