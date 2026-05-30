export interface JobListing {
  slug: string;
  title: string;
  department: string;
  location: string;
  type: string;
  summary: string;
  aboutRole: string[];
  requirements: string[];
}

export const JOB_LISTINGS: JobListing[] = [
  {
    slug: "platform-engineer",
    title: "Platform Engineer",
    department: "Engineering",
    location: "Luxembourg / Remote EU",
    type: "Full-time",
    summary: "Build Mediloop's multi-tenant healthcare platform and developer APIs.",
    aboutRole: [
      "Design and ship backend services on Neon/PostgreSQL.",
      "Collaborate on supplier API and pharmacy operational workflows.",
    ],
    requirements: [
      "Strong TypeScript/Node experience",
      "Experience with multi-tenant SaaS or healthcare systems",
    ],
  },
  {
    slug: "pharmacy-partnerships-manager",
    title: "Pharmacy Partnerships Manager",
    department: "Partnerships",
    location: "Luxembourg",
    type: "Full-time",
    summary: "Grow Mediloop's pharmacy network and onboarding programmes.",
    aboutRole: [
      "Own pharmacy partner pipeline and onboarding success.",
      "Work with product and operations on rollout playbooks.",
    ],
    requirements: [
      "Partnership or account management experience in healthcare or SaaS",
      "Fluent in English; French/German a plus",
    ],
  },
];

export function getJobBySlug(slug: string): JobListing | undefined {
  return JOB_LISTINGS.find((job) => job.slug === slug);
}
