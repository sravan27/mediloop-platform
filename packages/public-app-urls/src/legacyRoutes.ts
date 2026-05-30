import {
  careersHomeUrl,
  developersHomeUrl,
  type PublicAppUrls,
} from "./resolve";

/** Map legacy website hash route `/developers/*` to developers app docs path. */
export function legacyDeveloperWebsitePathToDocsPath(
  websitePath: string,
): string {
  const normalized = websitePath.replace(/^\/+/, "").replace(/\/+$/, "");
  if (!normalized || normalized === "developers") {
    return "/docs";
  }
  const rest = normalized.replace(/^developers\/?/, "");
  if (!rest) return "/docs";
  if (rest === "authentication") {
    return "/docs/supplier-api/authentication";
  }
  return `/docs/${rest}`;
}

export function developersAppUrlForLegacyWebsitePath(
  urls: PublicAppUrls,
  websitePath: string,
): string {
  const docsPath = legacyDeveloperWebsitePathToDocsPath(websitePath);
  return `${developersHomeUrl(urls)}${docsPath}`;
}

/** Map legacy website careers routes to careers app paths. */
export function legacyCareersWebsitePathToCareersPath(
  websitePath: string,
): string {
  const normalized = websitePath.replace(/^\/+/, "").replace(/\/+$/, "");
  if (!normalized || normalized === "careers") {
    return "/";
  }
  if (normalized.startsWith("jobs/")) {
    const id = normalized.slice("jobs/".length).split("/")[0];
    return id ? `/jobs/${id}` : "/jobs";
  }
  return `/${normalized.replace(/^careers\/?/, "")}`;
}

export function careersAppUrlForLegacyWebsitePath(
  urls: PublicAppUrls,
  websitePath: string,
): string {
  const path = legacyCareersWebsitePathToCareersPath(websitePath);
  const base = careersHomeUrl(urls);
  if (path === "/") return base;
  return `${base}${path}`;
}
