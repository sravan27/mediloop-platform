import { Router } from "oak";
import {
  loginRateLimiter,
  registrationRateLimiter,
} from "../../../shared/middleware/rateLimitMiddleware.ts";
import {
  validateEmail,
  validateFullName,
  validatePassword,
} from "../../../shared/utils/validation.ts";
import { marketplaceCustomerRegistrationService } from "../services/marketplaceCustomerRegistrationService.ts";
import { marketplaceCustomerAuthService } from "../services/marketplaceCustomerAuthService.ts";
import { MarketplaceProfileNotActiveError } from "../services/marketplaceCustomerProfileService.ts";

const marketplaceAuthRoutes = new Router();

function getClientIP(ctx: { request: { headers: Headers; ip?: string } }): string {
  const forwarded = ctx.request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return ctx.request.ip || "unknown";
}

function getUserAgent(ctx: { request: { headers: Headers } }): string {
  return ctx.request.headers.get("user-agent") || "unknown";
}

marketplaceAuthRoutes.post(
  "/api/marketplace/auth/register",
  registrationRateLimiter,
  async (ctx) => {
    try {
      const body = await ctx.request.body({ type: "json" }).value;
      const email = typeof body.email === "string" ? body.email.trim() : "";
      const password = typeof body.password === "string" ? body.password : "";
      const fullName = typeof body.fullName === "string"
        ? body.fullName.trim()
        : typeof body.full_name === "string"
        ? body.full_name.trim()
        : "";

      if (!email || !password || !fullName) {
        ctx.response.status = 400;
        ctx.response.body = {
          error: "Email, password, and full name are required",
        };
        return;
      }

      const emailValidation = validateEmail(email);
      if (!emailValidation.valid) {
        ctx.response.status = 400;
        ctx.response.body = { error: emailValidation.error };
        return;
      }
      const passwordValidation = validatePassword(password);
      if (!passwordValidation.valid) {
        ctx.response.status = 400;
        ctx.response.body = { error: passwordValidation.error };
        return;
      }
      const nameValidation = validateFullName(fullName);
      if (!nameValidation.valid) {
        ctx.response.status = 400;
        ctx.response.body = { error: nameValidation.error };
        return;
      }

      const result = await marketplaceCustomerRegistrationService.register(
        email,
        password,
        fullName,
      );

      ctx.response.status = 201;
      ctx.response.body = {
        message: result.message,
        userId: result.userId,
        email: result.email,
        requiresVerification: result.requiresVerification,
        authenticated: false,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes("User already exists")) {
        ctx.response.status = 409;
        ctx.response.body = { error: msg };
        return;
      }
      if (msg.includes('Role "marketplace_customer" not found')) {
        ctx.response.status = 503;
        ctx.response.body = {
          error: "Marketplace auth not configured — apply migration_136",
        };
        return;
      }
      console.error("[marketplace/auth] register error:", error);
      ctx.response.status = 500;
      ctx.response.body = { error: "Registration failed" };
    }
  },
);

marketplaceAuthRoutes.post(
  "/api/marketplace/auth/login",
  loginRateLimiter,
  async (ctx) => {
    try {
      const body = await ctx.request.body({ type: "json" }).value;
      const email = typeof body.email === "string" ? body.email.trim() : "";
      const password = typeof body.password === "string" ? body.password : "";

      if (!email || !password) {
        ctx.response.status = 400;
        ctx.response.body = { error: "Email and password required" };
        return;
      }

      const { tokens, session } = await marketplaceCustomerAuthService.login(
        email,
        password,
        getClientIP(ctx),
        getUserAgent(ctx),
      );

      ctx.response.body = { ...tokens, ...session };
    } catch (error) {
      if (error instanceof MarketplaceProfileNotActiveError) {
        ctx.response.status = 403;
        ctx.response.body = {
          error: "Marketplace account is not active",
          status: error.status,
        };
        return;
      }
      const code = (error as Error & { code?: string }).code;
      if (code === "EMAIL_NOT_VERIFIED") {
        ctx.response.status = 403;
        ctx.response.body = {
          error: "Please verify your email address before logging in",
          requiresVerification: true,
        };
        return;
      }
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes("Invalid login credentials")) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Invalid email or password" };
        return;
      }
      if (msg.includes("session tenant missing")) {
        ctx.response.status = 503;
        ctx.response.body = { error: msg };
        return;
      }
      console.error("[marketplace/auth] login error:", error);
      ctx.response.status = 500;
      ctx.response.body = { error: "Login failed" };
    }
  },
);

marketplaceAuthRoutes.get("/api/marketplace/auth/session", async (ctx) => {
  try {
    const user = ctx.state.user as { id: string } | undefined;
    if (!user?.id) {
      ctx.response.status = 401;
      ctx.response.body = {
        authenticated: false,
        error: "Unauthorized",
      };
      return;
    }

    const session = await marketplaceCustomerAuthService.getSessionForUserId(
      user.id,
    );
    ctx.response.body = session;
  } catch (error) {
    if (error instanceof MarketplaceProfileNotActiveError) {
      ctx.response.status = 403;
      ctx.response.body = {
        authenticated: false,
        error: "Marketplace account is not active",
        status: error.status,
      };
      return;
    }
    console.error("[marketplace/auth] session error:", error);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load session" };
  }
});

marketplaceAuthRoutes.post("/api/marketplace/auth/logout", async (ctx) => {
  try {
    const authHeader = ctx.request.headers.get("Authorization");
    if (authHeader?.startsWith("Bearer ")) {
      await marketplaceCustomerAuthService.logout(
        authHeader.substring(7),
      );
    }
    ctx.response.body = { message: "Logged out successfully" };
  } catch (error) {
    console.error("[marketplace/auth] logout error:", error);
    ctx.response.status = 500;
    ctx.response.body = { error: "Logout failed" };
  }
});

export { marketplaceAuthRoutes };
