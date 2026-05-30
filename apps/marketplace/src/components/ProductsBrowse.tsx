"use client";

import Link from "next/link";
import { CatalogProductCard } from "@mediloop/catalog-ui";
import type { CatalogPresentationModel } from "@mediloop/catalog-ui";
import type { CatalogProduct } from "@mediloop/public-marketplace-catalog";

function toPresentationModel(product: CatalogProduct): CatalogPresentationModel {
  return {
    id: product.id,
    title: product.name,
    description: product.description,
    imageUrl: product.image || undefined,
    category: product.category,
    brand: product.brand,
    priceLabel: product.price > 0 ? `€${product.price.toFixed(2)}` : null,
    availabilityLabel: product.stock > 0 ? "In stock" : "Check availability",
  };
}

type ProductsBrowseProps = {
  products: CatalogProduct[];
};

export function ProductsBrowse({ products }: ProductsBrowseProps) {
  if (products.length === 0) {
    return (
      <div
        className="rounded-lg border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-600"
        data-testid="marketplace-products-empty"
      >
        No public listings are available right now. Pharmacy and supplier partners
        publish eligible OTC and parapharmacy products from the operational dashboard.
      </div>
    );
  }

  return (
    <div
      className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
      data-testid="marketplace-products-grid"
    >
      {products.map((product) => (
        <Link
          key={product.id}
          href={`/products/${encodeURIComponent(product.id)}`}
          className="block"
          data-testid={`marketplace-product-card-${product.id}`}
        >
          <CatalogProductCard item={toPresentationModel(product)} viewMode="grid" />
        </Link>
      ))}
    </div>
  );
}
