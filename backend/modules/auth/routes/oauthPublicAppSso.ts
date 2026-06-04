import { Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { config } from "../../../shared/config/env.ts";
import { loginRateLimiter } from "../../../shared/middleware/rateLimitMiddleware.ts";
import { enhancedJwtService } from "../services/enhancedJwtService.ts";
import { sessionService } from "../services/sessionService.ts";
import {
  authorizationCodeTtlSeconds,
  createAuthorizationCode,
  consumeAuthorizationCode,
} from "../services/oauthAuthorizationCodeService.ts";
import {
  getOAuthClient,
  isRedirectUriAllowed,
} from "../services/oauthPublicClients.ts";
import { marketplaceCustomerAuthService } from "../../marketplace/services/marketplaceCustomerAuthService.ts";
import { MarketplaceProfileNotActiveError } from "../../marketplace/services/marketplaceCustomerProfileService.ts";
import { MARKETPLACE_SESSION_TENANT_ID } from "../../marketplace/constants/marketplaceSessionTenant.ts";

const oauthPublicAppSsoRoutes = new Router();

const SUPPORTED_PKCE_METHOD = "S256";

function getClientIP(ctx: { request: { headers: Headers; ip?: string } }): string {
  const forwarded = ctx.request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return ctx.request.ip || "unknown";
}

function getUserAgent(ctx: { request: { headers: Headers } }): string {
  return ctx.request.headers.get("user-agent") || "unknown";
}

function isSafeReturnTo(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const path = raw.trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("://")) {
    return null;
  }
  return path;
}

type AuthorizeParams = {
  clientId: string;
  redirectUri: string;
  responseType: string;
  state: string | null;
  codeChallenge: string;
  codeChallengeMethod: string;
  returnTo: string | null;
};

function parseAuthorizeParams(url: URL): AuthorizeParams | { error: string; status: number } {
  const clientId = url.searchParams.get("client_id")?.trim() ?? "";
  const redirectUri = url.searchParams.get("redirect_uri")?.trim() ?? "";
  const responseType = url.searchParams.get("response_type")?.trim() ?? "";
  const state = url.searchParams.get("state");
  const codeChallenge = url.searchParams.get("code_challenge")?.trim() ?? "";
  const codeChallengeMethod = url.searchParams.get("code_challenge_method")?.trim() ??
    "";
  const returnToRaw = url.searchParams.get("returnTo") ??
    url.searchParams.get("return_to");

  if (!clientId) {
    return { error: "client_id is required", status: 400 };
  }
  const client = getOAuthClient(clientId);
  if (!client) {
    return { error: "Invalid client_id", status: 400 };
  }
  if (!redirectUri || !isRedirectUriAllowed(client, redirectUri)) {
    return { error: "Invalid redirect_uri", status: 400 };
  }
  if (responseType !== "code") {
    return { error: "response_type must be code", status: 400 };
  }
  if (!codeChallenge) {
    return { error: "code_challenge is required", status: 400 };
  }
  if (codeChallengeMethod !== SUPPORTED_PKCE_METHOD) {
    return {
      error: "code_challenge_method must be S256",
      status: 400,
    };
  }

  return {
    clientId,
    redirectUri,
    responseType,
    state: state ?? null,
    codeChallenge,
    codeChallengeMethod,
    returnTo: isSafeReturnTo(returnToRaw),
  };
}

async function resolveUserFromBearer(
  ctx: { request: { headers: Headers; ip?: string } },
): Promise<{ id: string; email: string } | null> {
  const authHeader = ctx.request.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.substring(7);
  const verification = await enhancedJwtService.verifyToken(
    token,
    getClientIP(ctx),
  );
  if (!verification.valid || !verification.payload?.sub) return null;
  return {
    id: verification.payload.sub,
    email: verification.payload.email,
  };
}

function buildAuthorizeUrl(params: AuthorizeParams): string {
  const u = new URL(`${config.SERVICE_URL}/api/auth/oauth/authorize`);
  u.searchParams.set("client_id", params.clientId);
  u.searchParams.set("redirect_uri", params.redirectUri);
  u.searchParams.set("response_type", params.responseType);
  if (params.state) u.searchParams.set("state", params.state);
  u.searchParams.set("code_challenge", params.codeChallenge);
  u.searchParams.set("code_challenge_method", params.codeChallengeMethod);
  if (params.returnTo) u.searchParams.set("returnTo", params.returnTo);
  return u.toString();
}

function loginRedirectWithAuthorizeParams(authorizeUrl: string): string {
  const login = new URL(`${config.FRONTEND_URL}/login`);
  login.searchParams.set("returnTo", authorizeUrl);
  return login.toString();
}

async function issueAuthorizeRedirect(
  userId: string,
  params: AuthorizeParams,
  ip: string,
  userAgent: string,
): Promise<string> {
  const { code } = await createAuthorizationCode({
    userId,
    clientId: params.clientId,
    redirectUri: params.redirectUri,
    codeChallenge: params.codeChallenge,
    codeChallengeMethod: params.codeChallengeMethod,
    state: params.state,
    returnTo: params.returnTo,
  });

  await sessionService.logSecurityEvent(
    userId,
    MARKETPLACE_SESSION_TENANT_ID,
    "OAUTH_AUTHORIZATION_CODE_ISSUED",
    ip,
    userAgent,
    { client_id: params.clientId, redirect_uri: params.redirectUri },
  );

  const target = new URL(params.redirectUri);
  target.searchParams.set("code", code);
  if (params.state) target.searchParams.set("state", params.state);
  return target.toString();
}

/**
 * GET /api/auth/oauth/authorize
 * Requires dashboard session via Bearer (SPA) or browser cookie on API domain (future).
 * Unauthenticated → redirect to dashboard login with authorize URL as returnTo.
 */
oauthPublicAppSsoRoutes.get("/api/auth/oauth/authorize", async (ctx) => {
  const parsed = parseAuthorizeParams(ctx.request.url);
  if ("error" in parsed) {
    ctx.response.status = parsed.status;
    ctx.response.body = { error: parsed.error };
    return;
  }

  const user = await resolveUserFromBearer(ctx);
  if (!user) {
    const authorizeUrl = buildAuthorizeUrl(parsed);
    ctx.response.redirect(loginRedirectWithAuthorizeParams(authorizeUrl));
    return;
  }

  try {
    const redirectUrl = await issueAuthorizeRedirect(
      user.id,
      parsed,
      getClientIP(ctx),
      getUserAgent(ctx),
    );
    ctx.response.redirect(redirectUrl);
  } catch (err) {
    console.error("[oauth/authorize] error:", err);
    ctx.response.status = 500;
    ctx.response.body = { error: "Authorization failed" };
  }
});

/**
 * POST /api/auth/oauth/authorize/link
 * Dashboard SPA: exchange Bearer for a one-time authorize redirect URL (no cookie on API).
 */
oauthPublicAppSsoRoutes.post("/api/auth/oauth/authorize/link", async (ctx) => {
  try {
    const body = await ctx.request.body({ type: "json" }).value as Record<
      string,
      unknown
    >;
    const url = new URL("http://local/authorize");
    for (const [k, v] of Object.entries(body)) {
      if (typeof v === "string") url.searchParams.set(k, v);
    }
    const parsed = parseAuthorizeParams(url);
    if ("error" in parsed) {
      ctx.response.status = parsed.status;
      ctx.response.body = { error: parsed.error };
      return;
    }

    const user = await resolveUserFromBearer(ctx);
    if (!user) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authorization required" };
      return;
    }

    const redirectUrl = await issueAuthorizeRedirect(
      user.id,
      parsed,
      getClientIP(ctx),
      getUserAgent(ctx),
    );
    ctx.response.body = {
      redirect_url: redirectUrl,
      code_ttl_seconds: authorizationCodeTtlSeconds(),
    };
  } catch (err) {
    console.error("[oauth/authorize/link] error:", err);
    ctx.response.status = 500;
    ctx.response.body = { error: "Authorization failed" };
  }
});

async function parseTokenBody(
  ctx: { request: { body: () => { value: Promise<unknown> } } },
): Promise<Record<string, string>> {
  const contentType = ctx.request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const raw = await ctx.request.body({ type: "json" }).value as Record<
      string,
      unknown
    >;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  }
  const raw = await ctx.request.body({ type: "form" }).value as Record<
    string,
    string
  >;
  return raw ?? {};
}

/**
 * POST /api/auth/oauth/token
 */
oauthPublicAppSsoRoutes.post(
  "/api/auth/oauth/token",
  loginRateLimiter,
  async (ctx) => {
    try {
      const body = await parseTokenBody(ctx);
      const grantType = body.grant_type?.trim() ?? "";
      const code = body.code?.trim() ?? "";
      const redirectUri = body.redirect_uri?.trim() ?? "";
      const clientId = body.client_id?.trim() ?? "";
      const codeVerifier = body.code_verifier?.trim() ?? "";

      if (grantType !== "authorization_code") {
        ctx.response.status = 400;
        ctx.response.body = { error: "grant_type must be authorization_code" };
        return;
      }
      if (!code || !redirectUri || !clientId || !codeVerifier) {
        ctx.response.status = 400;
        ctx.response.body = { error: "Missing required token parameters" };
        return;
      }

      const client = getOAuthClient(clientId);
      if (!client) {
        ctx.response.status = 400;
        ctx.response.body = { error: "Invalid client_id" };
        return;
      }
      if (!isRedirectUriAllowed(client, redirectUri)) {
        ctx.response.status = 400;
        ctx.response.body = { error: "Invalid redirect_uri" };
        return;
      }

      const row = await consumeAuthorizationCode({
        code,
        clientId,
        redirectUri,
        codeVerifier,
      });
      if (!row) {
        ctx.response.status = 400;
        ctx.response.body = {
          error: "Invalid or expired authorization code",
        };
        return;
      }

      const { tokens, session } = await marketplaceCustomerAuthService
        .issueSessionForUserId(row.user_id, {
          profileOrigin: "sso_link",
          ipAddress: getClientIP(ctx),
          userAgent: getUserAgent(ctx),
        });

      await sessionService.logSecurityEvent(
        row.user_id,
        MARKETPLACE_SESSION_TENANT_ID,
        "OAUTH_TOKEN_EXCHANGED",
        getClientIP(ctx),
        getUserAgent(ctx),
        { client_id: clientId },
      );

      ctx.response.body = {
        ...tokens,
        ...session,
        return_to: row.return_to,
      };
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
          error: "Please verify your email address",
          requiresVerification: true,
        };
        return;
      }
      console.error("[oauth/token] error:", error);
      ctx.response.status = 500;
      ctx.response.body = { error: "Token exchange failed" };
    }
  },
);

export { oauthPublicAppSsoRoutes };
