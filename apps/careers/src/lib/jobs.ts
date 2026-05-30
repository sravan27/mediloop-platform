export interface JobListing {
  slug: string;
  title: string;
  department: string;
  location: string;
  summary: string;
}

export const JOB_LISTINGS: JobListing[] = [
  {
    slug: "platform-engineer",
    title: "Platform Engineer",
    department: "Engineering",
    location: "Luxembourg / Remote EU",
    summary: "Build Mediloop's multi-tenant healthcare platform and developer APIs.",
  },
  {
    slug: "pharmacy-partnerships-manager",
    title: "Pharmacy Partnerships Manager",
    department: "Partnerships",
    location: "Luxembourg",
    summary: "Grow Mediloop's pharmacy network and onboarding programmes.",
  },
];

export function getJobBySlug(slug: string): JobListing | undefined {
  return JOB_LISTINGS.find((job) => job.slug === slug);
}
