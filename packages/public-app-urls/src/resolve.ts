/**
 * Shared public app URL resolution for Mediloop subdomain boundaries.
 * Supports Vite (VITE_*) and Next.js (NEXT_PUBLIC_*) env prefixes.
 */

export const DEFAULT_PUBLIC_APP_URLS = {
  website: "http://localhost:3001",
  dashboard: "http://localhost:3000",
  developers: "http://localhost:3003",
  /** Dedicated marketplace app — local dev on port 3004. */
  marketplace: "http://localhost:3004",
  /** Until careers app exists at localhost:3005, same as website for hash fallback when unset. */
  careers: "http://localhost:3005",
} as const;

export type PublicAppKey = keyof typeof DEFAULT_PUBLIC_APP_URLS;
export type PublicAppUrls = Record<PublicAppKey, string>;

const ENV_KEY_SUFFIX: Record<PublicAppKey, string> = {
  website: "WEBSITE",
  dashboard: "DASHBOARD",
  developers: "DEVELOPERS",
  marketplace: "MARKETPLACE",
  careers: "CAREERS",
};

function envVarNames(key: PublicAppKey): readonly string[] {
  const suffix = ENV_KEY_SUFFIX[key];
  return [
    `VITE_MEDILOOP_${suffix}_URL`,
    `NEXT_PUBLIC_MEDILOOP_${suffix}_URL`,
  ] as const;
}

function readEnvValue(
  env: Record<string, string | undefined>,
  key: PublicAppKey,
): string | undefined {
  for (const name of envVarNames(key)) {
    const value = env[name]?.trim();
    if (value) return value;
  }
  if (key === "dashboard") {
    const legacy = env.VITE_DASHBOARD_URL?.trim();
    if (legacy) return legacy;
  }
  return undefined;
}

export function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export function resolvePublicAppUrls(
  env: Record<string, string | undefined> = {},
): PublicAppUrls {
  const urls: PublicAppUrls = { ...DEFAULT_PUBLIC_APP_URLS };
  for (const key of Object.keys(DEFAULT_PUBLIC_APP_URLS) as PublicAppKey[]) {
    const value = readEnvValue(env, key);
    if (value) {
      urls[key] = stripTrailingSlash(value);
    }
  }
  return urls;
}

export function isWebsiteHostedApp(
  urls: PublicAppUrls,
  app: "marketplace" | "careers",
): boolean {
  return stripTrailingSlash(urls[app]) === stripTrailingSlash(urls.website);
}

export function marketplaceHomeUrl(urls: PublicAppUrls): string {
  if (isWebsiteHostedApp(urls, "marketplace")) {
    return `${stripTrailingSlash(urls.website)}/#/products`;
  }
  return stripTrailingSlash(urls.marketplace);
}

export function marketplaceProductsUrl(urls: PublicAppUrls): string {
  if (isWebsiteHostedApp(urls, "marketplace")) {
    return `${stripTrailingSlash(urls.website)}/#/products`;
  }
  return `${stripTrailingSlash(urls.marketplace)}/products`;
}

export function marketplaceProductUrl(
  urls: PublicAppUrls,
  productId: string,
): string {
  const encoded = encodeURIComponent(productId);
  if (isWebsiteHostedApp(urls, "marketplace")) {
    return `${stripTrailingSlash(urls.website)}/#/products/${encoded}`;
  }
  return `${stripTrailingSlash(urls.marketplace)}/products/${encoded}`;
}

export function careersHomeUrl(urls: PublicAppUrls): string {
  if (isWebsiteHostedApp(urls, "careers")) {
    return `${stripTrailingSlash(urls.website)}/#/careers`;
  }
  return stripTrailingSlash(urls.careers);
}

export function developersHomeUrl(urls: PublicAppUrls): string {
  return stripTrailingSlash(urls.developers);
}

export function developersDocsUrl(
  urls: PublicAppUrls,
  docPath = "/docs/supplier-api",
): string {
  const path = docPath.startsWith("/") ? docPath : `/${docPath}`;
  return `${developersHomeUrl(urls)}${path}`;
}

export function dashboardUrl(urls: PublicAppUrls, path = ""): string {
  const base = stripTrailingSlash(urls.dashboard);
  if (!path) return base;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalized}`;
}

/** Placeholder for PR2 Supabase developer login on developers app. */
export const DEVELOPERS_LOGIN_PATH = "/login";

export function developersLoginUrl(urls: PublicAppUrls): string {
  return `${developersHomeUrl(urls)}${DEVELOPERS_LOGIN_PATH}`;
}

/** Candidate login on careers public app. */
export const CAREERS_LOGIN_PATH = "/login";

export function careersLoginUrl(urls: PublicAppUrls): string {
  return `${stripTrailingSlash(urls.careers)}${CAREERS_LOGIN_PATH}`;
}
