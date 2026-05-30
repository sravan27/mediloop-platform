import { resolvePublicAppUrls } from "@mediloop/public-app-urls";

export function getCareersPublicAppUrls() {
  return resolvePublicAppUrls(process.env as Record<string, string | undefined>);
}

export function getWebsiteHomeUrl(): string {
  return getCareersPublicAppUrls().website;
}

export function getDevelopersHomeUrl(): string {
  return getCareersPublicAppUrls().developers;
}

export function getCareersLoginUrl(): string {
  const base = getCareersPublicAppUrls().careers;
  return `${base}/login`;
}
