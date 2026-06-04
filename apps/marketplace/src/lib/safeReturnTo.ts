const MAX_RETURN_TO_LENGTH = 2048;

const ALLOWED_PREFIXES = [
  "/products",
  "/categories",
  "/cart",
  "/account",
] as const;

/**
 * Same-origin relative marketplace paths only (no open redirects).
 */
export function safeMarketplaceReturnTo(
  raw: string | null | undefined,
  fallback = "/products",
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_RETURN_TO_LENGTH) return fallback;

  let path: string;
  try {
    path = decodeURIComponent(trimmed);
  } catch {
    return fallback;
  }

  const lower = path.toLowerCase();
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("://") ||
    path.includes("\\") ||
    lower.includes("javascript:") ||
    lower.includes("data:") ||
    lower.includes("vbscript:") ||
    /[\u0000-\u001F\u007F]/.test(path)
  ) {
    return fallback;
  }

  const allowed = ALLOWED_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
  return allowed ? path : fallback;
}
