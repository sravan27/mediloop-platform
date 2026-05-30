import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Community",
  description: "Mediloop developer community — forums and discussions (coming soon).",
  alternates: { canonical: "/community" },
};

export default function CommunityPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16" data-testid="developers-community-page">
      <h1 className="text-3xl font-semibold text-gray-900">Developer community</h1>
      <p className="mt-4 text-gray-600">
        Community forums and partner discussions — placeholder. See{" "}
        <Link href="/docs" className="text-ml-teal-700 underline">
          documentation
        </Link>{" "}
        for current integration guides.
      </p>
    </main>
  );
}
