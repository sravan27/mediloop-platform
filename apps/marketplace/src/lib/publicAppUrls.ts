import {
  careersHomeUrl,
  dashboardUrl,
  developersHomeUrl,
  marketplaceHomeUrl,
  resolvePublicAppUrls,
} from "@mediloop/public-app-urls";

export function getMarketplacePublicAppUrls() {
  return resolvePublicAppUrls(process.env as Record<string, string | undefined>);
}

export function getWebsiteHomeUrl(): string {
  return getMarketplacePublicAppUrls().website;
}

export function getDevelopersHomeUrl(): string {
  return developersHomeUrl(getMarketplacePublicAppUrls());
}

export function getCareersHomeUrl(): string {
  return careersHomeUrl(getMarketplacePublicAppUrls());
}

export function getDashboardLoginUrl(): string {
  return dashboardUrl(getMarketplacePublicAppUrls(), "/login");
}

export function getDashboardSignupUrl(): string {
  return dashboardUrl(getMarketplacePublicAppUrls(), "/signup");
}

export function getMarketplaceHomeUrl(): string {
  return marketplaceHomeUrl(getMarketplacePublicAppUrls());
}

export function getMediloopApiBase(): string {
  return (
    process.env.NEXT_PUBLIC_MEDILOOP_API_BASE?.trim() ||
    process.env.MEDILOOP_API_BASE?.trim() ||
    "http://localhost:8000"
  );
}

export function getMarketplaceSiteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3004";
}
