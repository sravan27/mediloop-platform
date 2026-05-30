import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getJobBySlug, JOB_LISTINGS } from "@/lib/jobs";

export function generateStaticParams() {
  return JOB_LISTINGS.map((job) => ({ slug: job.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const job = getJobBySlug(slug);
  if (!job) return { title: "Job not found" };
  return {
    title: job.title,
    description: job.summary,
    alternates: { canonical: `/jobs/${slug}` },
  };
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const job = getJobBySlug(slug);
  if (!job) notFound();

  return (
    <main className="mx-auto max-w-3xl px-6 py-16" data-testid="careers-job-detail-page">
      <Link href="/jobs" className="text-sm text-ml-teal-600 hover:underline">
        ← All roles
      </Link>
      <h1 className="mt-4 text-3xl font-semibold text-gray-900">{job.title}</h1>
      <p className="mt-2 text-sm text-gray-500">
        {job.department} · {job.location} · {job.type}
      </p>
      <p className="mt-6 text-gray-700">{job.summary}</p>

      <section className="mt-8 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">About the role</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
            {job.aboutRole.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Requirements</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
            {job.requirements.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </section>

      <p className="mt-8 rounded-lg border border-dashed border-gray-300 bg-white p-6 text-sm text-gray-600">
        Full application workflow remains on the marketing website during transition.
        Sign in to track applications when the Neon HR backend is connected.
      </p>
      <Link
        href="/login?returnTo=/candidate/applications"
        className="mt-6 inline-block rounded-lg bg-ml-teal-600 px-4 py-2 text-sm font-medium text-white"
      >
        Sign in to track applications
      </Link>
    </main>
  );
}
