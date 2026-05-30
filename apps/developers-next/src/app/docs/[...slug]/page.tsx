import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

const titles: Record<string, string> = {
  "getting-started": "Getting started",
  "supplier-api": "Supplier API overview",
  "supplier-api/authentication": "Authentication",
  "supplier-api/api-keys": "API keys",
  "supplier-api/catalog-import": "Catalog import",
  "supplier-api/marketplace-publishing": "Marketplace publishing",
  "supplier-api/errors": "Errors",
  changelog: "Changelog",
  sandbox: "Sandbox (coming soon)",
  webhooks: "Webhooks (coming soon)",
};

export function generateStaticParams() {
  return Object.keys(titles).map((key) => ({
    slug: key.split("/"),
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const key = slug.join("/");
  const title = titles[key];
  if (!title) return {};
  return {
    title,
    alternates: { canonical: `/docs/${slug.join("/")}` },
  };
}

export default async function DocPlaceholderPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const key = slug.join("/");
  const title = titles[key];
  if (!title) notFound();

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <Link href="/docs" className="text-sm text-ml-teal-600 hover:underline">
        ← Docs
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-gray-600">
        Placeholder — migrate content from apps/website
        <code className="mx-1 text-xs">/developers/{key}</code>.
      </p>
    </main>
  );
}
