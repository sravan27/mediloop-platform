import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailView } from "@/components/ProductDetailView";
import { loadPublicProductById } from "@/lib/products";

type ProductDetailPageProps = {
  params: Promise<{ productId: string }>;
};

export async function generateMetadata({
  params,
}: ProductDetailPageProps): Promise<Metadata> {
  const { productId } = await params;
  const result = await loadPublicProductById(productId);

  if (!result) {
    return {
      title: "Product not found",
      description: "Public marketplace product detail.",
    };
  }

  return {
    title: result.product.name,
    description: result.product.description,
    alternates: {
      canonical: `/products/${encodeURIComponent(result.product.id)}`,
    },
  };
}

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { productId } = await params;
  const result = await loadPublicProductById(productId);

  if (!result) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <ProductDetailView product={result.product} siblingProducts={result.siblings} />
    </main>
  );
}
