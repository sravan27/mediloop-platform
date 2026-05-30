import type { Metadata } from "next";
import { JobsList } from "@/components/JobsList";

export const metadata: Metadata = {
  title: "Open roles",
  description: "Open engineering, product, and partnerships roles at Mediloop.",
  alternates: { canonical: "/jobs" },
};

export default function JobsPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-semibold text-gray-900">Open roles</h1>
      <p className="mt-3 text-gray-600">
        Canonical job listings for Mediloop careers. Apply via the linked application form on
        mediloop.com during transition.
      </p>
      <div className="mt-8">
        <JobsList />
      </div>
    </main>
  );
}
