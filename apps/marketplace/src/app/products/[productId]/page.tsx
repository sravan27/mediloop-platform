import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MarketplaceComplianceNotice } from "@/components/MarketplaceComplianceNotice";
import { loadPublicProducts } from "@/lib/products";

type ProductDetailPageProps = {
  params: Promise<{ productId: string }>;
};

export async function generateMetadata({
  params,
}: ProductDetailPageProps): Promise<Metadata> {
  const { productId } = await params;
  const products = await loadPublicProducts();
  const product = products.find((entry) => entry.id === decodeURIComponent(productId));

  if (!product) {
    return {
      title: "Product",
      description: "Public marketplace product detail placeholder.",
    };
  }

  return {
    title: product.name,
    description: product.description,
    alternates: {
      canonical: `/products/${encodeURIComponent(product.id)}`,
    },
  };
}

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { productId } = await params;
  const decodedId = decodeURIComponent(productId);
  const products = await loadPublicProducts();
  const product = products.find((entry) => entry.id === decodedId);

  if (!product) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <Link href="/products" className="text-sm text-ml-teal-600 hover:underline">
        ← Back to products
      </Link>

      <article className="mt-6 rounded-lg border border-gray-200 bg-white p-8">
        <p className="text-xs uppercase tracking-wide text-gray-500">{product.category}</p>
        <h1 className="mt-2 text-2xl font-semibold text-gray-900">{product.name}</h1>
        <p className="mt-1 text-sm text-gray-500">{product.brand}</p>
        {product.price > 0 ? (
          <p className="mt-4 text-lg font-medium text-gray-900">
            €{product.price.toFixed(2)}
          </p>
        ) : null}
        <p className="mt-4 text-sm text-gray-700">{product.description}</p>

        <div
          className="mt-8 rounded-md border border-dashed border-gray-300 bg-gray-50 p-4 text-sm text-gray-600"
          data-testid="marketplace-product-detail-placeholder"
        >
          Full product detail, cart, and checkout will ship in later marketplace phases.
          This route establishes canonical SEO structure for public listings.
        </div>
      </article>

      <div className="mt-8">
        <MarketplaceComplianceNotice />
      </div>
    </main>
  );
}
