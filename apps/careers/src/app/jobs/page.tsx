import type { Metadata } from "next";
import Link from "next/link";
import { JobsList } from "@/components/JobsList";

export const metadata: Metadata = {
  title: "Open roles",
  description: "Current open positions at Mediloop.",
  alternates: { canonical: "/jobs" },
};

export default function JobsPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16" data-testid="careers-jobs-page">
      <Link href="/" className="text-sm text-ml-teal-600 hover:underline">
        ← Careers home
      </Link>
      <h1 className="mt-4 text-3xl font-semibold text-gray-900">Open roles</h1>
      <p className="mt-2 text-gray-600">
        Placeholder listings — full application workflow comes with Neon HR
        integration.
      </p>
      <div className="mt-8">
        <JobsList />
      </div>
    </main>
  );
}
