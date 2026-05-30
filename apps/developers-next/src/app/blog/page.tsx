import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Blog",
  description: "Mediloop developer blog — integration stories and platform updates (coming soon).",
  alternates: { canonical: "/blog" },
};

export default function BlogPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16" data-testid="developers-blog-page">
      <h1 className="text-3xl font-semibold text-gray-900">Developer blog</h1>
      <p className="mt-4 text-gray-600">
        Engineering posts and integration stories — coming soon. Read the{" "}
        <Link href="/docs/changelog" className="text-ml-teal-700 underline">
          changelog
        </Link>{" "}
        for platform updates.
      </p>
    </main>
  );
}
