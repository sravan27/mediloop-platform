import type { MetadataRoute } from "next";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3003";

const docPaths = [
  "",
  "/getting-started",
  "/supplier-api",
  "/supplier-api/authentication",
  "/supplier-api/api-keys",
  "/supplier-api/catalog-import",
  "/supplier-api/marketplace-publishing",
  "/supplier-api/errors",
  "/changelog",
  "/sandbox",
  "/webhooks",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    {
      url: siteUrl,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    { url: `${siteUrl}/blog`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${siteUrl}/community`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
    { url: `${siteUrl}/events`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
    { url: `${siteUrl}/changelog`, lastModified: now, changeFrequency: "weekly", priority: 0.6 },
    ...docPaths.map((path) => ({
      url: `${siteUrl}/docs${path}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: path === "" ? 0.9 : 0.7,
    })),
  ];
}
