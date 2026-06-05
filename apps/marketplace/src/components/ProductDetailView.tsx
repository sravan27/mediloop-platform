"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CatalogDetailLayout,
  CatalogDetailTabs,
  CatalogPrevNextNav,
} from "@mediloop/catalog-ui";
import {
  getCatalogComplianceState,
  PRESCRIPTION_REFERENCE_COPY,
  type CatalogBrowseProduct,
} from "@mediloop/public-marketplace-catalog";
import { MarketplaceComplianceNotice } from "@/components/MarketplaceComplianceNotice";
import { MarketplaceListingReviewsSection } from "@/components/MarketplaceListingReviewsSection";
import { MarketplaceSaveProductButton } from "@/components/MarketplaceSaveProductButton";
import { useMarketplaceCart } from "@/context/MarketplaceCartContext";

type ProductDetailViewProps = {
  product: CatalogBrowseProduct;
  siblingProducts: CatalogBrowseProduct[];
};

export function ProductDetailView({ product, siblingProducts }: ProductDetailViewProps) {
  const { addItem } = useMarketplaceCart();
  const [quantity, setQuantity] = useState(1);
  const compliance = getCatalogComplianceState(product);

  const currentIndex = siblingProducts.findIndex((entry) => entry.id === product.id);
  const prevProduct = currentIndex > 0 ? siblingProducts[currentIndex - 1] : null;
  const nextProduct =
    currentIndex >= 0 && currentIndex < siblingProducts.length - 1
      ? siblingProducts[currentIndex + 1]
      : null;

  const detailTabs = useMemo(
    () => [
      {
        id: "details",
        label: "Details",
        content: (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-700">
            <dl className="space-y-3">
              <div className="flex gap-4">
                <dt className="w-28 text-gray-500">Category</dt>
                <dd>{product.category}</dd>
              </div>
              <div className="flex gap-4">
                <dt className="w-28 text-gray-500">Type</dt>
                <dd>{product.type}</dd>
              </div>
              {product.brand ? (
                <div className="flex gap-4">
                  <dt className="w-28 text-gray-500">Brand</dt>
                  <dd>{product.brand}</dd>
                </div>
              ) : null}
            </dl>
            <CatalogPrevNextNav
              className="mt-6"
              previous={
                prevProduct
                  ? { id: prevProduct.id, title: prevProduct.name, imageUrl: prevProduct.image }
                  : null
              }
              next={
                nextProduct
                  ? { id: nextProduct.id, title: nextProduct.name, imageUrl: nextProduct.image }
                  : null
              }
              onNavigate={(id) => {
                window.location.href = `/products/${encodeURIComponent(id)}`;
              }}
            />
          </div>
        ),
      },
      {
        id: "reviews",
        label: "Reviews",
        content: <MarketplaceListingReviewsSection listingId={product.id} />,
      },
      {
        id: "shipping",
        label: "Shipping",
        content: (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-700">
            <p>
              <strong>Standard delivery:</strong> 2–3 business days
            </p>
            <p className="mt-2">
              <strong>Free delivery:</strong> on eligible orders over €50
            </p>
            <p className="mt-4 text-xs text-gray-500">
              Checkout and payment remain on the marketing website during transition.
            </p>
          </div>
        ),
      },
    ],
    [product, prevProduct, nextProduct],
  );

  return (
    <div data-testid="marketplace-product-detail">
      <CatalogDetailLayout
        breadcrumb={
          <Link href="/products" className="text-sm text-ml-teal-600 hover:underline">
            ← Back to products
          </Link>
        }
        gallery={
          product.image ? (
            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={product.image}
                alt={product.name}
                className="aspect-square w-full object-cover"
              />
            </div>
          ) : (
            <div className="flex aspect-square items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-gray-50 text-sm text-gray-500">
              No image
            </div>
          )
        }
        summary={
          <div className="space-y-6">
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">{product.category}</p>
              <h1 className="mt-2 text-3xl font-semibold text-gray-900">{product.name}</h1>
              {product.brand ? <p className="mt-1 text-gray-600">by {product.brand}</p> : null}
            </div>

            {compliance.showPrescriptionNotice ? (
              <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                {PRESCRIPTION_REFERENCE_COPY}
              </p>
            ) : null}

            <div className="border-y border-gray-200 py-4">
              <p className="text-3xl font-semibold text-ml-teal-700">
                {compliance.canAddToCart ? `€${product.price.toFixed(2)}` : "Reference listing"}
              </p>
            </div>

            <p className="text-gray-700">{product.description}</p>

            {compliance.canAddToCart ? (
              <div className="space-y-4">
                <MarketplaceSaveProductButton listingId={product.id} className="relative inline-block" />
                <div className="flex items-center gap-3">
                  <label htmlFor="quantity" className="text-sm text-gray-700">
                    Quantity
                  </label>
                  <input
                    id="quantity"
                    type="number"
                    min={1}
                    max={Math.max(product.stock, 1)}
                    value={quantity}
                    onChange={(event) =>
                      setQuantity(Math.max(1, Number(event.target.value) || 1))
                    }
                    className="w-20 rounded-md border border-gray-300 px-2 py-1 text-sm"
                  />
                </div>
                <button
                  type="button"
                  className="w-full rounded-lg bg-ml-teal-600 px-4 py-3 text-sm font-medium text-white hover:bg-ml-teal-700"
                  onClick={() =>
                    addItem(
                      {
                        id: product.id,
                        listingId: product.id,
                        name: product.name,
                        price: product.price,
                        imageUrl: product.image,
                        category: product.category,
                      },
                      quantity,
                    )
                  }
                >
                  Add to cart
                </button>
                <Link href="/cart" className="block text-center text-sm text-ml-teal-700 underline">
                  View cart
                </Link>
              </div>
            ) : (
              <p className="text-sm text-gray-500">Not available for public marketplace purchase.</p>
            )}

            <MarketplaceComplianceNotice />
          </div>
        }
        below={<CatalogDetailTabs tabs={detailTabs} defaultTabId="details" />}
      />
    </div>
  );
}
