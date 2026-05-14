/**
 * Browser origin used after signup and for links that must match email templates.
 * Set `VITE_PUBLIC_APP_URL` to the same value as backend `PUBLIC_FRONTEND_URL` / `FRONTEND_URL`
 * (e.g. `http://localhost:3000` when using the repo Vite default port).
 */
export function getPublicAppOrigin(): string {
  const raw = import.meta.env.VITE_PUBLIC_APP_URL?.trim();
  if (raw) {
    try {
      return new URL(raw).origin;
    } catch {
      /* ignore invalid */
    }
  }
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return "http://localhost:3000";
}
