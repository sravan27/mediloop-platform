export interface JobListing {
  id: string;
  slug: string;
  title: string;
  department: string;
  location: string;
  type: string;
  specialty: string;
  description: string;
  aboutRole: string[];
  responsibilities: string[];
  requirements: string[];
  niceToHave: string[];
  benefits: string[];
  hiringProcess: string[];
  teamInfo: string;
  salary: string;
  status: "active" | "paused" | "closed";
  tags: string[];
}

function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Canonical careers listings — migrated from website seed data. */
export const JOB_LISTINGS: JobListing[] = [
  {
    id: "job_001_fullstack_dev",
    slug: "senior-full-stack-developer",
    title: "Senior Full Stack Developer",
    department: "Engineering",
    location: "Luxembourg City, Luxembourg",
    type: "Full-time",
    specialty: "Engineering",
    description:
      "Join our engineering team to build the future of digital healthcare with cutting-edge technologies.",
    aboutRole: [
      "As a Senior Full Stack Developer at Mediloop, you'll be at the forefront of transforming healthcare delivery across Europe.",
      "You'll work on our core platform that connects patients, healthcare providers, and pharmacies.",
    ],
    responsibilities: [
      "Design and develop full-stack features using React, Node.js, and modern cloud technologies",
      "Architect scalable, secure, and HIPAA-compliant solutions",
      "Mentor junior developers and conduct code reviews",
    ],
    requirements: [
      "5+ years of professional software development experience",
      "Strong proficiency in React, TypeScript, and Node.js",
      "Experience with PostgreSQL and cloud platforms",
    ],
    niceToHave: [
      "Healthcare or medical technology industry experience",
      "Knowledge of HL7, FHIR, or other healthcare data standards",
    ],
    benefits: [
      "Competitive salary (€70,000 - €90,000)",
      "Flexible working hours and hybrid remote options",
      "Professional development budget",
    ],
    hiringProcess: [
      "Application review within 5 business days",
      "Technical assessment and interviews with engineering team",
      "Offer within 1 week of final interviews",
    ],
    teamInfo:
      "You'll join a team of talented engineers working on pharmacy, supplier, and patient platform capabilities.",
    salary: "€70,000 - €90,000",
    status: "active",
    tags: ["Engineering", "Full-Stack", "React", "Node.js", "Healthcare"],
  },
  {
    id: "job_002_product_manager",
    slug: "product-manager-patient-experience",
    title: "Product Manager - Patient Experience",
    department: "Product",
    location: "Luxembourg City, Luxembourg",
    type: "Full-time",
    specialty: "Product",
    description:
      "Lead the development of patient-facing features and define the roadmap for our mobile and web applications.",
    aboutRole: [
      "Define and execute product strategy for patient-facing applications across web and mobile.",
      "Work at the intersection of healthcare, technology, and user experience.",
    ],
    responsibilities: [
      "Own the product roadmap for patient-facing features",
      "Conduct user research and analyze product metrics",
      "Collaborate with design and engineering to deliver on schedule",
    ],
    requirements: [
      "3+ years of product management experience in consumer-facing digital products",
      "Strong analytical and stakeholder management skills",
      "Fluent in English",
    ],
    niceToHave: ["Healthcare industry experience", "Mobile product development experience"],
    benefits: [
      "Competitive salary (€60,000 - €80,000)",
      "Hybrid work arrangement",
      "Stock options",
    ],
    hiringProcess: [
      "Recruiter call and product case study",
      "Stakeholder and leadership interviews",
    ],
    teamInfo: "Our product team collaborates closely with design, engineering, and clinical teams.",
    salary: "€60,000 - €80,000",
    status: "active",
    tags: ["Product", "Patient Experience", "Healthcare"],
  },
  {
    id: "job_003_partnership_manager",
    slug: "medical-partnership-manager",
    title: "Medical Partnership Manager",
    department: "Business Development",
    location: "Paris, France",
    type: "Full-time",
    specialty: "Business",
    description:
      "Build and maintain strategic relationships with healthcare providers, hospitals, and clinics across France.",
    aboutRole: [
      "Expand Mediloop's network of healthcare providers in France.",
      "Combine business development with healthcare expertise.",
    ],
    responsibilities: [
      "Identify and engage healthcare provider partners",
      "Present Mediloop's platform to medical professionals",
      "Negotiate partnership agreements",
    ],
    requirements: [
      "Experience in healthcare business development or account management",
      "Fluent in French and English",
      "Willingness to travel within France",
    ],
    niceToHave: ["Medical or clinical background", "Telemedicine platform experience"],
    benefits: ["Competitive base salary plus commission", "Company car or transport allowance"],
    hiringProcess: ["Phone screen", "Case presentation", "Final interview with country manager"],
    teamInfo: "You'll join our France business development team working across Europe.",
    salary: "€55,000 - €75,000",
    status: "active",
    tags: ["Business Development", "Healthcare", "France"],
  },
  {
    id: "platform-engineer",
    slug: "platform-engineer",
    title: "Platform Engineer",
    department: "Engineering",
    location: "Luxembourg / Remote EU",
    type: "Full-time",
    specialty: "Engineering",
    description: "Build Mediloop's multi-tenant healthcare platform and developer APIs.",
    aboutRole: [
      "Design and ship backend services on Neon/PostgreSQL.",
      "Collaborate on supplier API and pharmacy operational workflows.",
    ],
    responsibilities: [
      "Build scalable backend services",
      "Improve developer platform and operational tooling",
    ],
    requirements: [
      "Strong TypeScript/Node experience",
      "Experience with multi-tenant SaaS or healthcare systems",
    ],
    niceToHave: ["FHIR familiarity", "Marketplace platform experience"],
    benefits: ["Remote EU flexibility", "Learning budget"],
    hiringProcess: ["Technical screen", "System design", "Team fit interview"],
    teamInfo: "Platform engineering supports pharmacies, suppliers, and public apps.",
    salary: "Competitive",
    status: "active",
    tags: ["Engineering", "Platform"],
  },
  {
    id: "pharmacy-partnerships-manager",
    slug: "pharmacy-partnerships-manager",
    title: "Pharmacy Partnerships Manager",
    department: "Partnerships",
    location: "Luxembourg",
    type: "Full-time",
    specialty: "Partnerships",
    description: "Grow Mediloop's pharmacy network and onboarding programmes.",
    aboutRole: [
      "Own pharmacy partner pipeline and onboarding success.",
      "Work with product and operations on rollout playbooks.",
    ],
    responsibilities: [
      "Source and onboard pharmacy partners",
      "Support marketplace publishing adoption",
    ],
    requirements: [
      "Partnership or account management experience in healthcare or SaaS",
      "Fluent in English; French/German a plus",
    ],
    niceToHave: ["Pharmacy operations knowledge"],
    benefits: ["Health insurance", "Flexible hours"],
    hiringProcess: ["Recruiter screen", "Partnership case study", "Leadership interview"],
    teamInfo: "Partnerships works closely with pharmacy operations and supplier teams.",
    salary: "Competitive",
    status: "active",
    tags: ["Partnerships", "Pharmacy"],
  },
];

export function jobSlug(listing: JobListing): string {
  return listing.slug || slugify(listing.title);
}

export function getJobByIdentifier(identifier: string): JobListing | undefined {
  const decoded = decodeURIComponent(identifier);
  return JOB_LISTINGS.find(
    (job) => job.id === decoded || job.slug === decoded || jobSlug(job) === decoded,
  );
}

export function getActiveJobs(): JobListing[] {
  return JOB_LISTINGS.filter((job) => job.status === "active");
}

export function getJobApplyUrl(listing: JobListing, siteBaseUrl?: string): string {
  const path = `/jobs/${jobSlug(listing)}/apply`;
  if (!siteBaseUrl) {
    return path;
  }
  return `${siteBaseUrl.replace(/\/+$/, "")}${path}`;
}
