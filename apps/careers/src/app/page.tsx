import type { Metadata } from "next";
import Link from "next/link";
import { JobsList } from "@/components/JobsList";
import { getWebsiteHomeUrl } from "@/lib/publicAppUrls";

export const metadata: Metadata = {
  title: "Careers",
  description:
    "Join Mediloop — engineering and partnerships roles in healthcare infrastructure.",
  alternates: { canonical: "/" },
};

const benefits = [
  { title: "Health insurance", description: "Comprehensive coverage for you and your family" },
  { title: "Flexible hours", description: "Work when you are most productive" },
  { title: "Remote EU", description: "Work from Luxembourg or remote within the EU" },
  { title: "Learning budget", description: "Professional development support" },
];

export default function CareersHomePage() {
  const websiteUrl = getWebsiteHomeUrl();

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <section data-testid="careers-home-hero">
        <h1 className="text-3xl font-semibold text-gray-900">Careers at Mediloop</h1>
        <p className="mt-4 text-gray-600">
          Build healthcare infrastructure for pharmacies, suppliers, and patients.
          Public job listings are canonical on careers.mediloop.com.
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
      </section>

      <section className="mt-12">
        <h2 className="text-lg font-semibold text-gray-900">Why Mediloop</h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {benefits.map((benefit) => (
            <li
              key={benefit.title}
              className="rounded-xl border border-gray-200 bg-white p-4 text-sm"
            >
              <p className="font-medium text-gray-900">{benefit.title}</p>
              <p className="mt-1 text-gray-600">{benefit.description}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12">
        <h2 className="text-lg font-semibold text-gray-900">Open roles</h2>
        <div className="mt-4">
          <JobsList />
        </div>
      </section>

      <p className="mt-12 text-sm text-gray-500">
        Legacy <code>/careers</code> on{" "}
        <a href={websiteUrl} className="text-ml-teal-700 underline">
          mediloop.com
        </a>{" "}
        redirects here during transition.
      </p>
    </main>
  );
}
