import { Context, Next } from "oak";
import { enhancedJwtService } from "../services/enhancedJwtService.ts";
import { isMarketplaceSupplierApiKeyFormat } from "../../marketplace/utils/marketplaceSupplierApiKeyCrypto.ts";
import { isSupplierApiKeyFormat } from "../../supplier/utils/supplierApiKeyCrypto.ts";

// Public routes that don't require authentication
const PUBLIC_ROUTES = [
  "/register",
  "/api/auth/verify-email",
  "/api/auth/resend-verification",
  "/api/auth/verification-status",
  "/login",
  "/health",
  "/verify-token",
  "/refresh",
  "/auth/register",
  "/auth/login",
  "/auth/verify-token",
  "/auth/refresh",
  "/api/auth/request-password-reset-otp",
  "/api/auth/reset-password-with-otp",
  "/api/auth/request-password-reset-link",
  "/api/auth/reset-password-with-token",
  "/api/auth/verify-reset-token",
  "/invitations/validate",
  "/invitations/accept",
  "/api/oauth",
  "/api/luxtrust",
  "/api/docaposte",
  "/api/clinical/platform-stats",
  "/api/subscriptions/plans",
  "/api/partner-applications",
  "/api/marketplace/auth/register",
  "/api/marketplace/auth/login",
  "/api/auth/oauth/token",
  "/api/auth/oauth/authorize",
  "/ws/notifications",
];

/**
 * Exact paths that bypass JWT. Each route must enforce its own auth
 * (Stripe signature, delivery provider API key, etc.).
 */
export const PRE_AUTH_EXACT_PATHS: ReadonlySet<string> = new Set([
  "/api/webhooks/stripe",
  "/api/webhooks/stripe/orders",
  "/api/webhooks/stripe/marketplace",
  "/api/webhooks/stripe/connect",
  "/api/delivery/scan",
]);

export function isPreAuthExactPath(pathname: string): boolean {
  return PRE_AUTH_EXACT_PATHS.has(pathname);
}

export const authMiddleware = async (ctx: Context, next: Next) => {
  const path = ctx.request.url.pathname;

  if (isPreAuthExactPath(path)) {
    await next();
    return;
  }

  if (path.startsWith("/api/prescriptions/verify/")) {
    await next();
    return;
  }

  if (path.startsWith("/api/prescriptions/document-verify/")) {
    await next();
    return;
  }

  if (path.startsWith("/api/prescriptions/upload-document-verify/")) {
    await next();
    return;
  }

  if (
    path.startsWith("/api/public/marketplace") ||
    path.startsWith("/api/public/pharmacy/")
  ) {
    await next();
    return;
  }

  // Skip authentication for public routes
  if (PUBLIC_ROUTES.some((route) => path.includes(route))) {
    await next();
    return;
  }

  const authHeader = ctx.request.headers.get("Authorization");

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    ctx.response.status = 401;
    ctx.response.body = { message: "Authorization header required" };
    return;
  }

  const token = authHeader.substring(7).trim(); // Remove "Bearer " prefix

  // Machine credentials — route handlers verify hash + scopes (PR-18 / legacy supplier import).
  if (
    isMarketplaceSupplierApiKeyFormat(token) || isSupplierApiKeyFormat(token)
  ) {
    await next();
    return;
  }

  try {
    // Get client IP for security logging
    const forwarded = ctx.request.headers.get("x-forwarded-for");
    const ipAddress = forwarded
      ? forwarded.split(",")[0].trim()
      : ctx.request.ip || "unknown";

    // Validate JWT token using the enhanced JWT service
    const verification = await enhancedJwtService.verifyToken(token, ipAddress);

    if (!verification.valid) {
      ctx.response.status = 401;
      ctx.response.body = {
        message: verification.error || "Invalid or expired token",
      };
      return;
    }

    // Add the verified payload to the context for use in protected routes
    ctx.state.user = {
      id: verification.payload.sub,
      email: verification.payload.email,
      role: verification.payload.role,
      tenant_id: verification.payload.tenant_id,
      session_id: verification.session_id,
    };
    ctx.state.token = token;

    await next();
  } catch (error) {
    console.error("JWT verification error in middleware:", error);
    ctx.response.status = 401;
    ctx.response.body = { message: "Token verification failed" };
    return;
  }
};
