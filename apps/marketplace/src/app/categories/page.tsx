import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Categories",
  description: "Browse Mediloop marketplace categories — placeholder for category discovery.",
  alternates: {
    canonical: "/categories",
  },
};

export default function CategoriesPage() {
  const placeholders = ["Wellness", "Parapharmacy", "Baby care", "Vitamins"];

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <h1 className="text-3xl font-semibold text-gray-900">Categories</h1>
      <p className="mt-3 max-w-2xl text-base text-gray-600">
        Category filters will connect to live marketplace taxonomy in a later phase.
        Browse all public listings on the products page for now.
      </p>

      <ul
        className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        data-testid="marketplace-categories-placeholder"
      >
        {placeholders.map((category) => (
          <li
            key={category}
            className="rounded-lg border border-gray-200 bg-white p-4 text-sm font-medium text-gray-800"
          >
            {category}
          </li>
        ))}
      </ul>

      <Link
        href="/products"
        className="mt-8 inline-flex text-sm text-ml-teal-600 hover:underline"
      >
        View all products
      </Link>
    </main>
  );
}
