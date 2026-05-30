import {
  careersHomeUrl,
  developersHomeUrl,
  marketplaceHomeUrl,
  marketplaceProductUrl,
  marketplaceProductsUrl,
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

/** Map legacy website product routes to marketplace app paths. */
export function legacyMarketplaceWebsitePathToMarketplacePath(
  websitePath: string,
): string {
  const normalized = websitePath.replace(/^\/+/, "").replace(/\/+$/, "");
  if (!normalized || normalized === "products") {
    return "/products";
  }
  if (normalized.startsWith("products/")) {
    const id = normalized.slice("products/".length).split("/")[0];
    return id ? `/products/${id}` : "/products";
  }
  return `/${normalized}`;
}

export function marketplaceAppUrlForLegacyWebsitePath(
  urls: PublicAppUrls,
  websitePath: string,
): string {
  const path = legacyMarketplaceWebsitePathToMarketplacePath(websitePath);
  if (path === "/products") {
    return marketplaceProductsUrl(urls);
  }
  const productMatch = path.match(/^\/products\/([^/]+)$/);
  if (productMatch?.[1]) {
    return marketplaceProductUrl(urls, decodeURIComponent(productMatch[1]));
  }
  return `${marketplaceHomeUrl(urls)}${path}`;
}
