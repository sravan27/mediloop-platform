import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeveloperDocView } from "@/components/docs/DeveloperDocView";
import { getAllDocSlugs, getDocPage, slugToDocPath } from "@/lib/docRoutes";
import { DOC_PAGES } from "@/lib/developerDocsContent";
import { getDevelopersPortalLoginUrl } from "@/lib/publicAppUrls";

export function generateStaticParams() {
  return getAllDocSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const path = slugToDocPath(slug);
  const page = DOC_PAGES[path];
  if (!page) return { title: "Not found" };
  return {
    title: page.title,
    description: page.description,
    keywords: page.seoKeywords,
    alternates: { canonical: path },
  };
}

export default async function DocPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const path = slugToDocPath(slug);
  if (!DOC_PAGES[path]) notFound();

  const page = getDocPage(slug);
  return (
    <DeveloperDocView
      page={page}
      slug={slug}
      loginUrl={getDevelopersPortalLoginUrl()}
    />
  );
}
