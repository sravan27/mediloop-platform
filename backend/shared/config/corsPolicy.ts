/**
 * Env-aware CORS allowlist (PR #241).
 * @see docs/operations/cors-allowed-origins-runbook.md — staging/production values.
 */
import { oakCors } from "https://deno.land/x/cors@v1.2.2/mod.ts";

type CorsEnv = "production" | "development" | "test" | string;

const LOCALHOST_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

function parseCsvOrigins(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function normalizeOrigins(origins: string[]): string[] {
  return [...new Set(origins.map((origin) => origin.trim()).filter(Boolean))];
}

function defaultOriginsForEnv(env: CorsEnv): string[] {
  const frontend = Deno.env.get("FRONTEND_URL") ?? "";
  const publicFrontend = Deno.env.get("PUBLIC_FRONTEND_URL") ?? "";
  const serviceUrl = Deno.env.get("SERVICE_URL") ?? "";
  const defaults = normalizeOrigins([frontend, publicFrontend, serviceUrl]);

  if (env === "production") {
    return defaults.filter((origin) => origin.startsWith("https://"));
  }

  const devLocalDefaults = [
    "http://localhost:3000",
    "http://localhost:3004",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3004",
    "http://127.0.0.1:5173",
  ];
  return normalizeOrigins([...defaults, ...devLocalDefaults]);
}

export function resolveAllowedCorsOrigins(env: CorsEnv): string[] {
  const explicit = parseCsvOrigins(Deno.env.get("CORS_ALLOWED_ORIGINS"));
  if (explicit.length > 0) return normalizeOrigins(explicit);
  return defaultOriginsForEnv(env);
}

export function isCorsOriginAllowed(
  requestOrigin: string | null | undefined,
  env: CorsEnv,
  allowedOrigins: Set<string>,
): boolean {
  if (!requestOrigin) return false;
  if (allowedOrigins.has(requestOrigin)) return true;
  if (env === "test" && LOCALHOST_REGEX.test(requestOrigin)) return true;
  return false;
}

export function createCorsMiddleware(env: CorsEnv) {
  const allowedOrigins = resolveAllowedCorsOrigins(env);

  return oakCors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Mediloop-Tenant-Id",
      "X-Mediloop-Membership-Id",
      "X-Request-Id",
    ],
  });
}
