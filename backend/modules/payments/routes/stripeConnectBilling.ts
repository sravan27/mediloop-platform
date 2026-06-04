/**
 * PR 2 — Stripe Connect billing routes (Rail A payout onboarding).
 */

import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { buildPrescriptionActor } from "../../prescriptions/routes/buildPrescriptionActor.ts";
import {
  ConnectFeatureDisabledError,
  isStripeConnectEnabled,
} from "../services/stripeConnectConfig.ts";
import {
  ConnectOnboardingService,
  ConnectOnboardingServiceError,
  isConnectManagerRole,
} from "../services/connectOnboardingService.ts";
import { defaultConnectOnboardingService } from "../services/connectOnboardingServiceFactory.ts";

const router = new Router();

type JwtUser = { id?: string; role?: string };

export type ConnectRouteAccess = {
  userId: string;
  role: string;
  tenantId: string;
  scope: "platform" | "tenant";
};

export function resolveConnectRouteAccess(
  ctx: Context,
  explicitTenantId?: string | null,
): ConnectRouteAccess | null {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) return null;

  const globalRole = (user.role || "").toLowerCase();
  const actor = buildPrescriptionActor(ctx);

  if (globalRole === "superadmin") {
    const tenantId = explicitTenantId ?? actor?.tenantId;
    if (!tenantId) return null;
    return {
      userId: user.id,
      role: globalRole,
      tenantId,
      scope: "platform",
    };
  }

  if (!actor?.tenantId) return null;
  if (explicitTenantId && explicitTenantId !== actor.tenantId) {
    return null;
  }

  if (!isConnectManagerRole(actor.role)) {
    return null;
  }

  return {
    userId: user.id,
    role: actor.role,
    tenantId: actor.tenantId,
    scope: "tenant",
  };
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof ConnectFeatureDisabledError) {
    ctx.response.status = 503;
    ctx.response.body = { error: err.message, code: err.code };
    return;
  }
  if (err instanceof ConnectOnboardingServiceError) {
    ctx.response.status = err.status;
    ctx.response.body = { error: err.message, code: err.code };
    return;
  }
  console.error("[stripeConnectBilling]", err);
  ctx.response.status = 500;
  ctx.response.body = { error: "Internal Server Error" };
}

function clientMeta(ctx: Context) {
  return {
    ipAddress: ctx.request.ip,
    userAgent: ctx.request.headers.get("user-agent") ?? undefined,
  };
}

export function connectStatusHandler(
  service?: ConnectOnboardingService,
) {
  return async (ctx: Context) => {
    const url = new URL(ctx.request.url);
    const access = resolveConnectRouteAccess(
      ctx,
      url.searchParams.get("tenantId"),
    );
    if (!access) {
      ctx.response.status = 403;
      ctx.response.body = {
        error: "Forbidden",
        code: "connect_access_denied",
      };
      return;
    }

    try {
      const resolved = service ?? defaultConnectOnboardingService();
      resolved.assertConnectManagerRole(access.role);
      const status = await resolved.getStatus(access.tenantId);
      ctx.response.status = 200;
      ctx.response.body = {
        ...status,
        connectEnabled: isStripeConnectEnabled(),
      };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function connectOnboardingLinkHandler(
  service?: ConnectOnboardingService,
) {
  return async (ctx: Context) => {
    const access = resolveConnectRouteAccess(ctx);
    if (!access) {
      ctx.response.status = 403;
      ctx.response.body = {
        error: "Forbidden",
        code: "connect_access_denied",
      };
      return;
    }

    let body: Record<string, unknown> = {};
    try {
      body = await ctx.request.body({ type: "json" }).value as Record<
        string,
        unknown
      >;
    } catch {
      body = {};
    }

    if (containsBankFields(body)) {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "Bank details must be collected by Stripe, not Mediloop.",
        code: "bank_fields_rejected",
      };
      return;
    }

    const returnUrl = typeof body.returnUrl === "string"
      ? body.returnUrl
      : typeof body.return_url === "string"
        ? body.return_url
        : "";
    const refreshUrl = typeof body.refreshUrl === "string"
      ? body.refreshUrl
      : typeof body.refresh_url === "string"
        ? body.refresh_url
        : returnUrl;

    if (!returnUrl.startsWith("http")) {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "returnUrl is required",
        code: "invalid_return_url",
      };
      return;
    }

    try {
      const resolved = service ?? defaultConnectOnboardingService();
      resolved.assertConnectManagerRole(access.role);
      const result = await resolved.createOnboardingLink({
        tenantId: access.tenantId,
        actorUserId: access.userId,
        returnUrl,
        refreshUrl,
        jurisdiction: body.jurisdiction === "FR" ? "FR" : "LU",
        ...clientMeta(ctx),
      });
      ctx.response.status = 200;
      ctx.response.body = sanitizeOnboardingLinkResponse(result);
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function connectSyncHandler(
  service?: ConnectOnboardingService,
) {
  return async (ctx: Context) => {
    const url = new URL(ctx.request.url);
    const access = resolveConnectRouteAccess(
      ctx,
      url.searchParams.get("tenantId"),
    );
    if (!access) {
      ctx.response.status = 403;
      ctx.response.body = {
        error: "Forbidden",
        code: "connect_access_denied",
      };
      return;
    }

    try {
      const resolved = service ?? defaultConnectOnboardingService();
      resolved.assertConnectManagerRole(access.role);
      const status = await resolved.syncAccount({
        tenantId: access.tenantId,
        actorUserId: access.userId,
        ...clientMeta(ctx),
      });
      ctx.response.status = 200;
      ctx.response.body = status;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

function containsBankFields(body: Record<string, unknown> | null | undefined): boolean {
  if (!body || typeof body !== "object") return false;
  const banned = [
    "iban",
    "account_number",
    "accountNumber",
    "routing_number",
    "routingNumber",
    "bank_account",
    "bankAccount",
  ];
  return banned.some((key) => key in body);
}

function sanitizeOnboardingLinkResponse(
  result: Awaited<ReturnType<ConnectOnboardingService["createOnboardingLink"]>>,
) {
  return {
    url: result.url,
    expiresAt: result.expiresAt,
    account: result.account,
  };
}

router.get("/api/billing/connect/status", connectStatusHandler());
router.post("/api/billing/connect/onboarding-link", connectOnboardingLinkHandler());
router.post("/api/billing/connect/sync", connectSyncHandler());

export const stripeConnectBillingRoutes = router;
