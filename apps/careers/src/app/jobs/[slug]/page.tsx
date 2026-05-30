import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JobDetailSections } from "@/components/JobDetailSections";
import { getActiveJobs, getJobByIdentifier, jobSlug } from "@/lib/jobs";

export function generateStaticParams() {
  return getActiveJobs().map((job) => ({ slug: jobSlug(job) }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const job = getJobByIdentifier(slug);
  if (!job) return { title: "Job not found" };
  return {
    title: job.title,
    description: job.description,
    alternates: { canonical: `/jobs/${jobSlug(job)}` },
  };
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const job = getJobByIdentifier(slug);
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
      <div className="mt-8">
        <JobDetailSections job={job} />
      </div>
    </main>
  );
}
