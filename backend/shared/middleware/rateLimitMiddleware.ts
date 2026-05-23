/**
 * Rate Limiting Middleware for Deno Backend
 *
 * Provides IP-based rate limiting using Deno KV store.
 * Matches Supabase's rate limiting behavior.
 *
 * File: auth-backend/middleware/rateLimitMiddleware.ts
 */

import { Context, Middleware } from "oak";
import { kvStore } from "../services/kvStore.ts";

interface RateLimitConfig {
  windowMs: number; // Time window in milliseconds
  maxRequests: number; // Max requests per window
  keyPrefix: string; // Prefix for KV keys (e.g., "ratelimit:login")
  message?: string; // Custom error message
}

// Dev-only bypass for localhost. Prevents the per-IP register/login KV buckets
// from blocking the developer iterating against `localhost` (where every client
// shares the loopback address). Disabled entirely outside development. Set
// RATELIMIT_DISABLE_LOOPBACK=1 to opt out and exercise the limiter locally.
const LOOPBACK_IPS = new Set([
  "127.0.0.1",
  "::1",
  "::ffff:127.0.0.1",
  "localhost",
]);

const isDevEnvironment = (): boolean => {
  const env = (Deno.env.get("NODE_ENV") || "development").toLowerCase();
  return env !== "production";
};

const shouldBypassForLoopback = (ip: string): boolean => {
  if (!isDevEnvironment()) return false;
  if ((Deno.env.get("RATELIMIT_DISABLE_LOOPBACK") || "").trim() === "1") {
    return false;
  }
  return LOOPBACK_IPS.has(ip);
};

interface RateLimitData {
  count: number;
  startTime: number;
  firstAttempt: number;
}

function envInt(name: string, fallback: number): number {
  const raw = Deno.env.get(name);
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.floor(n);
}

/**
 * Get client IP address from request
 * Handles X-Forwarded-For header for proxied requests
 */
const getClientIP = (ctx: Context): string => {
  const forwarded = ctx.request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return ctx.request.ip || "unknown";
};

/**
 * Create a rate limiter middleware
 *
 * @param config Rate limit configuration
 * @returns Oak middleware function
 *
 * Example:
 * ```typescript
 * const limiter = createRateLimiter({
 *   windowMs: 15 * 60 * 1000,  // 15 minutes
 *   maxRequests: 5,
 *   keyPrefix: 'ratelimit:login',
 *   message: 'Too many login attempts'
 * });
 *
 * authRoutes.post('/api/auth/login', limiter, async (ctx) => {
 *   // ... login logic
 * });
 * ```
 */
export const createRateLimiter = (config: RateLimitConfig): Middleware => {
  return async (ctx: Context, next: () => Promise<unknown>) => {
    const clientIP = getClientIP(ctx);

    if (shouldBypassForLoopback(clientIP)) {
      ctx.response.headers.set("X-RateLimit-Bypass", "loopback-dev");
      await next();
      return;
    }

    const key = ["ratelimit", config.keyPrefix, clientIP];

    try {
      const existing = (await kvStore.get(key)) as RateLimitData | null;
      const now = Date.now();

      // First request in window
      if (!existing) {
        await kvStore.set(
          key,
          {
            count: 1,
            startTime: now,
            firstAttempt: now,
          },
          { expireIn: config.windowMs },
        );

        // Set rate limit headers
        ctx.response.headers.set(
          "X-RateLimit-Limit",
          config.maxRequests.toString(),
        );
        ctx.response.headers.set(
          "X-RateLimit-Remaining",
          (config.maxRequests - 1).toString(),
        );
        ctx.response.headers.set(
          "X-RateLimit-Reset",
          new Date(now + config.windowMs).toISOString(),
        );

        await next();
        return;
      }

      const { count, startTime } = existing;
      const elapsed = now - startTime;

      // Window expired, reset counter
      if (elapsed > config.windowMs) {
        await kvStore.set(
          key,
          {
            count: 1,
            startTime: now,
            firstAttempt: now,
          },
          { expireIn: config.windowMs },
        );

        ctx.response.headers.set(
          "X-RateLimit-Limit",
          config.maxRequests.toString(),
        );
        ctx.response.headers.set(
          "X-RateLimit-Remaining",
          (config.maxRequests - 1).toString(),
        );
        ctx.response.headers.set(
          "X-RateLimit-Reset",
          new Date(now + config.windowMs).toISOString(),
        );

        await next();
        return;
      }

      // Rate limit exceeded
      if (count >= config.maxRequests) {
        const remainingMs = config.windowMs - elapsed;
        const remainingSec = Math.ceil(remainingMs / 1000);

        console.warn(
          `[Rate Limit] IP ${clientIP} exceeded limit for ${config.keyPrefix}: ${count}/${config.maxRequests} requests`,
        );

        ctx.response.status = 429;
        ctx.response.body = {
          error: config.message || "Too many requests. Please try again later.",
          retryAfter: remainingSec,
          limit: config.maxRequests,
          remaining: 0,
          resetAt: new Date(now + remainingMs).toISOString(),
        };
        ctx.response.headers.set("Retry-After", remainingSec.toString());
        ctx.response.headers.set(
          "X-RateLimit-Limit",
          config.maxRequests.toString(),
        );
        ctx.response.headers.set("X-RateLimit-Remaining", "0");
        ctx.response.headers.set(
          "X-RateLimit-Reset",
          new Date(now + remainingMs).toISOString(),
        );
        return;
      }

      // Increment counter
      await kvStore.set(
        key,
        {
          ...existing,
          count: count + 1,
        },
        { expireIn: config.windowMs },
      );

      // Set rate limit headers
      const remaining = config.maxRequests - count - 1;
      ctx.response.headers.set(
        "X-RateLimit-Limit",
        config.maxRequests.toString(),
      );
      ctx.response.headers.set("X-RateLimit-Remaining", remaining.toString());
      ctx.response.headers.set(
        "X-RateLimit-Reset",
        new Date(startTime + config.windowMs).toISOString(),
      );

      await next();
    } catch (error) {
      console.error("[Rate Limit] Error:", error);
      // Fail open - allow request if rate limiting fails
      // This prevents rate limiting from breaking the app
      await next();
    }
  };
};

// ========== PREDEFINED RATE LIMITERS ==========
// These match Supabase's rate limiting strategy.
//
// Every limiter below reads its window/max from env vars (with the historical
// hard-coded values as defaults), so prod tuning and incident response do not
// require a code change. Set, e.g., `RATELIMIT_LOGIN_MAX=2` in the deploy
// environment and restart the API. Values are read once at process start.

/**
 * Login Rate Limiter
 * 5 attempts per 15 minutes (prevents brute force attacks)
 *
 * Env: RATELIMIT_LOGIN_WINDOW_MS, RATELIMIT_LOGIN_MAX
 */
export const loginRateLimiter = createRateLimiter({
  windowMs: envInt("RATELIMIT_LOGIN_WINDOW_MS", 15 * 60 * 1000),
  maxRequests: envInt("RATELIMIT_LOGIN_MAX", 5),
  keyPrefix: "ratelimit:login",
  message: "Too many login attempts. Please try again in 15 minutes.",
});

/**
 * Password Reset Rate Limiter
 * 1 request per minute (prevents email spam)
 *
 * Env: RATELIMIT_PASSWORD_RESET_WINDOW_MS, RATELIMIT_PASSWORD_RESET_MAX
 */
export const passwordResetRateLimiter = createRateLimiter({
  windowMs: envInt("RATELIMIT_PASSWORD_RESET_WINDOW_MS", 60 * 1000),
  maxRequests: envInt("RATELIMIT_PASSWORD_RESET_MAX", 1),
  keyPrefix: "ratelimit:password_reset",
  message:
    "Password reset already requested. Please wait 60 seconds before trying again.",
});

/**
 * OTP Rate Limiter
 * 3 requests per 15 minutes (prevents OTP spam)
 *
 * Env: RATELIMIT_OTP_WINDOW_MS, RATELIMIT_OTP_MAX
 */
export const otpRateLimiter = createRateLimiter({
  windowMs: envInt("RATELIMIT_OTP_WINDOW_MS", 15 * 60 * 1000),
  maxRequests: envInt("RATELIMIT_OTP_MAX", 3),
  keyPrefix: "ratelimit:otp",
  message: "Too many OTP requests. Please try again in 15 minutes.",
});

/**
 * OTP Verification Rate Limiter
 * 10 attempts per 15 minutes (more permissive than OTP request).
 *
 * Env: RATELIMIT_OTP_VERIFY_WINDOW_MS, RATELIMIT_OTP_VERIFY_MAX
 */
export const otpVerifyRateLimiter = createRateLimiter({
  windowMs: envInt("RATELIMIT_OTP_VERIFY_WINDOW_MS", 15 * 60 * 1000),
  maxRequests: envInt("RATELIMIT_OTP_VERIFY_MAX", 10),
  keyPrefix: "ratelimit:otp_verify",
  message:
    "Too many OTP verification attempts. Please request a new OTP or try again in 15 minutes.",
});

/**
 * Reset-token verify limiter (UUID tokens — generous default).
 *
 * Env: RATELIMIT_TOKEN_VERIFY_WINDOW_MS, RATELIMIT_TOKEN_VERIFY_MAX
 */
export const tokenVerifyRateLimiter = createRateLimiter({
  windowMs: envInt("RATELIMIT_TOKEN_VERIFY_WINDOW_MS", 15 * 60 * 1000),
  maxRequests: envInt("RATELIMIT_TOKEN_VERIFY_MAX", 20),
  keyPrefix: "ratelimit:token_verify",
  message: "Too many password reset attempts. Please try again in 15 minutes.",
});

/**
 * Registration Rate Limiter
 * 3 registrations per hour (prevents spam accounts)
 *
 * Env: RATELIMIT_REGISTER_WINDOW_MS, RATELIMIT_REGISTER_MAX
 */
export const registrationRateLimiter = createRateLimiter({
  windowMs: envInt("RATELIMIT_REGISTER_WINDOW_MS", 60 * 60 * 1000),
  maxRequests: envInt("RATELIMIT_REGISTER_MAX", 3),
  keyPrefix: "ratelimit:register",
  message: "Too many registration attempts. Please try again later.",
});

/**
 * Token Refresh Rate Limiter
 * 10 refreshes per 5 minutes (prevents refresh abuse)
 *
 * Env: RATELIMIT_REFRESH_WINDOW_MS, RATELIMIT_REFRESH_MAX
 */
export const tokenRefreshRateLimiter = createRateLimiter({
  windowMs: envInt("RATELIMIT_REFRESH_WINDOW_MS", 5 * 60 * 1000),
  maxRequests: envInt("RATELIMIT_REFRESH_MAX", 10),
  keyPrefix: "ratelimit:refresh",
  message: "Too many token refresh attempts. Please log in again.",
});

/**
 * Generic API Rate Limiter
 * 100 requests per minute (prevents API abuse)
 *
 * Env: RATELIMIT_API_WINDOW_MS, RATELIMIT_API_MAX
 */
export const apiRateLimiter = createRateLimiter({
  windowMs: envInt("RATELIMIT_API_WINDOW_MS", 60 * 1000),
  maxRequests: envInt("RATELIMIT_API_MAX", 100),
  keyPrefix: "ratelimit:api",
  message: "Too many API requests. Please slow down.",
});

/**
 * Notifications write limiter
 * Applies to POST /api/notifications/* endpoints to reduce abuse.
 * Defaults are conservative and can be lowered in tests via env.
 */
export const notificationsWriteRateLimiter = createRateLimiter({
  windowMs: envInt("RATELIMIT_NOTIFICATIONS_WRITE_WINDOW_MS", 60 * 1000),
  maxRequests: envInt("RATELIMIT_NOTIFICATIONS_WRITE_MAX", 120),
  keyPrefix: "ratelimit:notifications_write",
  message: "Too many notification write requests. Please slow down.",
});

/**
 * Courier live GPS ingest — ~1 update / 2s sustained max per IP.
 */
export const deliveryLocationRateLimiter = createRateLimiter({
  windowMs: envInt("RATELIMIT_DELIVERY_LOCATION_WINDOW_MS", 60 * 1000),
  maxRequests: envInt("RATELIMIT_DELIVERY_LOCATION_MAX", 40),
  keyPrefix: "ratelimit:delivery_location",
  message: "Too many location updates. Please slow down.",
});
