import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Documentation",
  description: "Mediloop developer documentation index.",
  alternates: { canonical: "/docs" },
};

export default function DocsIndexPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16" data-testid="developers-docs-page">
      <Link href="/" className="text-sm text-ml-teal-600 hover:underline">
        ← Developers home
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">Developer docs</h1>
      <p className="mt-2 text-gray-600">
        Placeholder route — content migrates from apps/website in a follow-up
        PR.
      </p>
    </main>
  );
}
