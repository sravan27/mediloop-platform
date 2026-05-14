import { Context, Next } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { enhancedJwtService } from "../../modules/auth/services/enhancedJwtService.ts";
import { sessionService } from "../../modules/auth/services/sessionService.ts";

export const tokenBlacklistMiddleware = async (ctx: Context, next: Next) => {
  // Skip blacklist check for certain routes that don't require authentication
  const skipRoutes = [
    "/health",
    "/auth/login",
    "/auth/register",
    "/auth/password-reset",
  ];

  if (skipRoutes.some((route) => ctx.request.url.pathname.includes(route))) {
    await next();
    return;
  }

  const authHeader = ctx.request.headers.get("Authorization");

  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7).trim();
    // Clients sometimes send `Bearer undefined` before login; skip DB noise.
    if (!token || token === "undefined" || !token.includes(".")) {
      await next();
      return;
    }

    try {
      // jwt_blacklist / jwt_sessions store SHA-256 of the JWT, not the raw string.
      const tokenHash = await enhancedJwtService.accessTokenSha256(token);
      const isBlacklisted = await sessionService.isTokenBlacklisted(tokenHash);

      if (isBlacklisted) {
        ctx.response.status = 401;
        ctx.response.body = {
          error: "Token has been revoked",
          code: "TOKEN_BLACKLISTED",
        };
        return;
      }
    } catch (error) {
      console.error("Error checking token blacklist:", error);
      // Continue processing - don't block on blacklist check errors
    }
  }

  await next();
};
