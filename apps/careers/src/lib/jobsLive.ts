import {
  fetchPublicJobById,
  fetchPublicJobs,
  type PublicJob,
} from "@mediloop/public-jobs-api";
import {
  getActiveJobs,
  getJobByIdentifier,
  jobSlug,
  type JobListing,
} from "./jobs";

function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function mapPublicJobToListing(job: PublicJob): JobListing {
  return {
    id: job.id,
    slug: slugify(job.title),
    title: job.title,
    department: job.department,
    location: job.location,
    type: job.type,
    specialty: job.specialty,
    description: job.description,
    aboutRole: job.aboutRole ?? [],
    responsibilities: job.responsibilities ?? [],
    requirements: job.requirements ?? [],
    niceToHave: job.niceToHave ?? [],
    benefits: job.benefits ?? [],
    hiringProcess: job.hiringProcess ?? [],
    teamInfo: job.teamInfo ?? "",
    salary: job.salary ?? "Competitive",
    status: job.status,
    tags: job.tags ?? [],
  };
}

function nextPublicEnv(): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_JOBS_API_BASE: process.env.NEXT_PUBLIC_JOBS_API_BASE,
    NEXT_PUBLIC_RECRUITMENT_API_BASE: process.env.NEXT_PUBLIC_RECRUITMENT_API_BASE,
  };
}

export async function fetchLiveJobs(): Promise<{
  jobs: JobListing[];
  source: "live" | "static";
  error?: string;
}> {
  const result = await fetchPublicJobs({ status: "active" }, { env: nextPublicEnv() });

  if (result.success && result.jobs.length > 0) {
    return {
      jobs: result.jobs.map(mapPublicJobToListing),
      source: "live",
    };
  }

  return {
    jobs: getActiveJobs(),
    source: "static",
    error: result.error,
  };
}

export async function resolveJobByIdentifier(
  identifier: string,
): Promise<{ job: JobListing; source: "live" | "static" } | null> {
  const staticJob = getJobByIdentifier(identifier);
  const env = nextPublicEnv();

  if (staticJob) {
    const liveById = await fetchPublicJobById(staticJob.id, { env });
    if (liveById.success && liveById.job) {
      return { job: mapPublicJobToListing(liveById.job), source: "live" };
    }
  }

  const liveByIdentifier = await fetchPublicJobById(identifier, { env });
  if (liveByIdentifier.success && liveByIdentifier.job) {
    return { job: mapPublicJobToListing(liveByIdentifier.job), source: "live" };
  }

  if (staticJob) {
    return { job: staticJob, source: "static" };
  }

  return null;
}

export function getLocalJobApplyPath(job: JobListing): string {
  return `/jobs/${jobSlug(job)}/apply`;
}

export { jobSlug };
