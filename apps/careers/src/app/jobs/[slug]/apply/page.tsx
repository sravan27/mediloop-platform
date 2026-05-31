import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JobApplicationPageView } from "@/components/JobApplicationPageView";
import { resolveJobByIdentifier } from "@/lib/jobsLive";
import { jobSlug } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const resolved = await resolveJobByIdentifier(slug);
  if (!resolved) return { title: "Apply" };
  return {
    title: `Apply · ${resolved.job.title}`,
    alternates: { canonical: `/jobs/${jobSlug(resolved.job)}/apply` },
  };
}

export default async function JobApplyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const resolved = await resolveJobByIdentifier(slug);
  if (!resolved) notFound();

  return <JobApplicationPageView job={resolved.job} />;
}
