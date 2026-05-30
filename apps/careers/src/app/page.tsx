import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Careers",
  description: "Work at Mediloop — open roles in engineering and partnerships.",
  alternates: { canonical: "/" },
};

export default function CareersHomePage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-semibold text-gray-900">Careers at Mediloop</h1>
      <p className="mt-4 text-gray-600">
        Public job listings are available without login. Candidate account and
        application tracking require Supabase sign-in (temporary identity layer).
      </p>
      <div className="mt-8 flex flex-wrap gap-4">
        <Link
          href="/jobs"
          className="rounded-lg bg-ml-teal-600 px-4 py-2 text-sm font-medium text-white"
        >
          View open roles
        </Link>
        <Link
          href="/login"
          className="rounded-lg border border-ml-teal-600 px-4 py-2 text-sm font-medium text-ml-teal-700"
        >
          Candidate login
        </Link>
      </div>
    </main>
  );
}
