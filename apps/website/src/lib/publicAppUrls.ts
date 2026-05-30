import {
  careersHomeUrl,
  careersLoginUrl,
  dashboardUrl,
  developersDocsUrl,
  developersHomeUrl,
  developersLoginUrl,
  marketplaceHomeUrl,
  marketplaceProductUrl,
  marketplaceProductsUrl,
  resolvePublicAppUrls,
  type PublicAppUrls,
} from "@mediloop/public-app-urls";

function viteEnv(): Record<string, string | undefined> {
  return import.meta.env as Record<string, string | undefined>;
}

let cached: PublicAppUrls | null = null;

export function getWebsitePublicAppUrls(): PublicAppUrls {
  if (!cached) {
    cached = resolvePublicAppUrls(viteEnv());
  }
  return cached;
}

/** Test helper — reset memoized config between tests. */
export function resetWebsitePublicAppUrlsCache(): void {
  cached = null;
}

export function getDevelopersHomeUrl(): string {
  return developersHomeUrl(getWebsitePublicAppUrls());
}

export function getDevelopersSupplierApiDocsUrl(): string {
  return developersDocsUrl(getWebsitePublicAppUrls());
}

export function getMarketplaceHomeUrl(): string {
  return marketplaceHomeUrl(getWebsitePublicAppUrls());
}

export function getMarketplaceProductsUrl(): string {
  return marketplaceProductsUrl(getWebsitePublicAppUrls());
}

export function getMarketplaceProductUrl(productId: string): string {
  return marketplaceProductUrl(getWebsitePublicAppUrls(), productId);
}

export function getCareersHomeUrl(): string {
  return careersHomeUrl(getWebsitePublicAppUrls());
}

export function getDevelopersLoginUrl(): string {
  return developersLoginUrl(getWebsitePublicAppUrls());
}

export function getCareersLoginUrl(): string {
  return careersLoginUrl(getWebsitePublicAppUrls());
}

export function getDashboardBaseUrl(): string {
  return getWebsitePublicAppUrls().dashboard;
}

export function getDashboardLoginUrl(): string {
  return dashboardUrl(getWebsitePublicAppUrls(), "/login");
}

export function getDashboardSignupUrl(): string {
  return dashboardUrl(getWebsitePublicAppUrls(), "/signup");
}
