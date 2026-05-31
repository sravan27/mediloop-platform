import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JobDetailsPageView } from "@/components/JobDetailsPageView";
import { jobSlug } from "@/lib/jobs";
import { resolveJobByIdentifier } from "@/lib/jobsLive";
import { getActiveJobs } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return getActiveJobs().map((job) => ({ slug: jobSlug(job) }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const resolved = await resolveJobByIdentifier(slug);
  if (!resolved) return { title: "Job not found" };
  return {
    title: resolved.job.title,
    description: resolved.job.description,
    alternates: { canonical: `/jobs/${jobSlug(resolved.job)}` },
  };
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const resolved = await resolveJobByIdentifier(slug);
  if (!resolved) notFound();

  return <JobDetailsPageView job={resolved.job} />;
}
