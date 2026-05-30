import type { Metadata } from "next";
import { MarketplaceComplianceNotice } from "@/components/MarketplaceComplianceNotice";
import { ProductsCatalogBrowse } from "@/components/ProductsCatalogBrowse";
import { loadPublicProducts } from "@/lib/products";
import { getMarketplaceSiteUrl } from "@/lib/publicAppUrls";

export const metadata: Metadata = {
  title: "Products",
  description:
    "Browse public OTC, wellness, and parapharmacy listings from Mediloop pharmacy and supplier partners.",
  alternates: {
    canonical: "/products",
  },
};

export default async function ProductsPage() {
  const products = await loadPublicProducts();

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <header className="max-w-3xl">
        <h1 className="text-3xl font-semibold text-gray-900">Products</h1>
        <p className="mt-3 text-base text-gray-600">
          Live public marketplace listings from pharmacy and supplier partners.
          Only published, eligible, public-safe products appear here.
        </p>
      </header>

      <div className="mt-6 max-w-3xl">
        <MarketplaceComplianceNotice />
      </div>

      <section className="mt-10" aria-label="Product listings">
        <ProductsCatalogBrowse products={products} />
      </section>

      <p className="mt-8 text-xs text-gray-500">
        Canonical URL: {getMarketplaceSiteUrl()}/products
      </p>
    </main>
  );
}
