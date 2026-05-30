import {
  DOC_LINKS,
  DOC_PAGES,
  type DocPage,
} from "@/lib/developerDocsContent";

export { DOC_LINKS, DOC_PAGES };
export type { DocPage };

/** Slug segments from URL to canonical docs path key. */
export function slugToDocPath(slug: string[]): string {
  if (!slug.length) return "/docs";
  return `/docs/${slug.join("/")}`;
}

export function getDocPage(slug: string[]): DocPage {
  const path = slugToDocPath(slug);
  return DOC_PAGES[path] ?? DOC_PAGES["/docs"];
}

export function getAllDocSlugs(): string[][] {
  return Object.keys(DOC_PAGES)
    .filter((key) => key.startsWith("/docs") && key !== "/docs")
    .map((key) => key.slice("/docs/".length).split("/"));
}

export function isMarketplacePublishingDoc(slug: string[]): boolean {
  return slug.join("/") === "supplier-api/marketplace-publishing";
}

export function isDocsOverview(slug: string[]): boolean {
  return slug.length === 0;
}
