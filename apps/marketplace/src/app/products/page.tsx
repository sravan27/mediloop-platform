import type { Metadata } from "next";
import { MarketplaceProductsPage } from "@/components/MarketplaceProductsPage";
import { loadPublicProducts } from "@/lib/products";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Products",
  description:
    "Browse public OTC, wellness, and parapharmacy listings from Mediloop pharmacy and supplier partners.",
  alternates: {
    canonical: "/products",
  },
};

export default async function ProductsPage() {
  const { products, error, apiBase } = await loadPublicProducts();

  return (
    <MarketplaceProductsPage
      products={products}
      fetchError={error}
      apiBase={apiBase}
    />
  );
}
