import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Events",
  description: "Mediloop developer events and webinars (coming soon).",
  alternates: { canonical: "/events" },
};

export default function EventsPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16" data-testid="developers-events-page">
      <h1 className="text-3xl font-semibold text-gray-900">Developer events</h1>
      <p className="mt-4 text-gray-600">
        Webinars and partner workshops — placeholder. Follow the{" "}
        <Link href="/docs/changelog" className="text-ml-teal-700 underline">
          changelog
        </Link>{" "}
        for releases.
      </p>
    </main>
  );
}
