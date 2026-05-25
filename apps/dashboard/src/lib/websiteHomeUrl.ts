/**
 * Public marketing site home URL (apps/website).
 * Override with `VITE_WEBSITE_URL` in deployed environments.
 */
export function getWebsiteHomeUrl(): string {
  const raw = import.meta.env.VITE_WEBSITE_URL?.trim();
  if (raw) {
    try {
      const url = new URL(raw);
      return url.href.endsWith("/") ? url.href : `${url.href}/`;
    } catch {
      /* fall through */
    }
  }

  if (import.meta.env.DEV) {
    return "http://localhost:3001/";
  }

  return "https://www.mediloop.com/";
}
