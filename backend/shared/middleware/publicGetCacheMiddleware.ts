import { Context, Next } from "oak";

type CachedEntry = {
  expiresAt: number;
  bodyText: string;
  contentType: string;
};

const cache = new Map<string, CachedEntry>();

const CACHEABLE_EXACT_PATHS = new Set([
  "/health",
  "/api/clinical/platform-stats",
  "/api/catalog/tree",
  "/api/subscriptions/plans",
]);

function envInt(name: string, fallback: number): number {
  const raw = Deno.env.get(name);
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.floor(n);
}

function isEnabled(): boolean {
  const raw = (Deno.env.get("PUBLIC_GET_CACHE_ENABLED") || "1").trim().toLowerCase();
  return raw !== "0" && raw !== "false" && raw !== "off";
}

function ttlMs(): number {
  return envInt("PUBLIC_GET_CACHE_TTL_MS", 15000);
}

export function isCacheablePublicGetRequest(ctx: Context): boolean {
  if (ctx.request.method !== "GET") return false;
  if (ctx.request.headers.has("authorization")) return false;
  const path = ctx.request.url.pathname;
  return CACHEABLE_EXACT_PATHS.has(path);
}

export async function publicGetCacheMiddleware(ctx: Context, next: Next) {
  if (!isEnabled() || !isCacheablePublicGetRequest(ctx)) {
    await next();
    return;
  }

  const key = ctx.request.url.pathname + ctx.request.url.search;
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > now) {
    ctx.response.status = 200;
    ctx.response.type = hit.contentType || "json";
    ctx.response.headers.set("X-Public-Cache", "HIT");
    ctx.response.headers.set("Cache-Control", "public, max-age=15");
    ctx.response.body = hit.contentType.includes("json")
      ? JSON.parse(hit.bodyText)
      : hit.bodyText;
    return;
  }

  await next();

  if (ctx.response.status !== 200 || ctx.response.body == null) {
    return;
  }

  const contentType = ctx.response.headers.get("content-type") || "application/json";
  const bodyText = contentType.includes("json")
    ? JSON.stringify(ctx.response.body)
    : String(ctx.response.body);
  cache.set(key, {
    expiresAt: now + ttlMs(),
    bodyText,
    contentType,
  });
  ctx.response.headers.set("X-Public-Cache", "MISS");
  ctx.response.headers.set("Cache-Control", "public, max-age=15");
}

