import {
  careersHomeUrl,
  dashboardUrl,
  developersDocsUrl,
  developersHomeUrl,
  developersLoginUrl,
  marketplaceHomeUrl,
  resolvePublicAppUrls,
  type PublicAppUrls,
} from "@mediloop/public-app-urls";

function nextEnv(): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_MEDILOOP_WEBSITE_URL: process.env.NEXT_PUBLIC_MEDILOOP_WEBSITE_URL,
    NEXT_PUBLIC_MEDILOOP_DASHBOARD_URL:
      process.env.NEXT_PUBLIC_MEDILOOP_DASHBOARD_URL,
    NEXT_PUBLIC_MEDILOOP_DEVELOPERS_URL:
      process.env.NEXT_PUBLIC_MEDILOOP_DEVELOPERS_URL,
    NEXT_PUBLIC_MEDILOOP_MARKETPLACE_URL:
      process.env.NEXT_PUBLIC_MEDILOOP_MARKETPLACE_URL,
    NEXT_PUBLIC_MEDILOOP_CAREERS_URL: process.env.NEXT_PUBLIC_MEDILOOP_CAREERS_URL,
    VITE_MEDILOOP_WEBSITE_URL: process.env.VITE_MEDILOOP_WEBSITE_URL,
    VITE_MEDILOOP_DASHBOARD_URL: process.env.VITE_MEDILOOP_DASHBOARD_URL,
    VITE_MEDILOOP_DEVELOPERS_URL: process.env.VITE_MEDILOOP_DEVELOPERS_URL,
    VITE_MEDILOOP_MARKETPLACE_URL: process.env.VITE_MEDILOOP_MARKETPLACE_URL,
    VITE_MEDILOOP_CAREERS_URL: process.env.VITE_MEDILOOP_CAREERS_URL,
    VITE_DASHBOARD_URL: process.env.VITE_DASHBOARD_URL,
  };
}

export function getDevelopersPublicAppUrls(): PublicAppUrls {
  return resolvePublicAppUrls(nextEnv());
}

export function getWebsiteHomeUrl(): string {
  return getDevelopersPublicAppUrls().website;
}

export function getDashboardHomeUrl(): string {
  return getDevelopersPublicAppUrls().dashboard;
}

export function getDashboardLoginUrl(): string {
  return dashboardUrl(getDevelopersPublicAppUrls(), "/login");
}

export function getDevelopersPortalHomeUrl(): string {
  return developersHomeUrl(getDevelopersPublicAppUrls());
}

export function getDevelopersHomeUrl(): string {
  return getDevelopersPortalHomeUrl();
}

export function getDevelopersPortalLoginUrl(): string {
  return developersLoginUrl(getDevelopersPublicAppUrls());
}

export function getCareersHomeUrl(): string {
  return careersHomeUrl(getDevelopersPublicAppUrls());
}

export {
  careersHomeUrl,
  developersDocsUrl,
  marketplaceHomeUrl,
};
