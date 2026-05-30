import type { MetadataRoute } from "next";
import { getActiveJobs, jobSlug } from "@/lib/jobs";
import { getCareersPublicAppUrls } from "@/lib/publicAppUrls";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? getCareersPublicAppUrls().careers;

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const jobs = getActiveJobs();

  return [
    { url: siteUrl, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/jobs`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    ...jobs.map((job) => ({
      url: `${siteUrl}/jobs/${jobSlug(job)}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
