import {
  marketplaceProductsUrl,
  resolvePublicAppUrls,
  stripTrailingSlash,
} from "@mediloop/public-app-urls";

function viteEnv(): Record<string, string | undefined> {
  return import.meta.env as Record<string, string | undefined>;
}

let cached: ReturnType<typeof resolvePublicAppUrls> | null = null;

export function getDashboardPublicAppUrls() {
  if (!cached) {
    cached = resolvePublicAppUrls(viteEnv());
  }
  return cached;
}

export function getMarketplaceProductsUrl(): string {
  return marketplaceProductsUrl(getDashboardPublicAppUrls());
}

export function getMarketplaceCallbackUrl(): string {
  const base = stripTrailingSlash(getDashboardPublicAppUrls().marketplace);
  return `${base}/auth/callback`;
}

export function getMarketplaceSsoCompleteUrl(): string {
  const base = stripTrailingSlash(getDashboardPublicAppUrls().marketplace);
  return `${base}/auth/sso-complete`;
}
