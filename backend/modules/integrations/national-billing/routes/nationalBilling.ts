/**
 * PR 3 — National billing / CNS provider linking (tenant-scoped).
 * @see docs/architecture/mediloop-payment-reimbursement-compliance-pr-plan.md
 */

import { Context, Router, RouterContext } from "oak";
import { buildPrescriptionActor } from "../../../prescriptions/routes/buildPrescriptionActor.ts";
import { requireRole } from "../../../auth/middleware/roleMiddleware.ts";
import {
  NationalBillingService,
  NationalBillingServiceError,
  nationalBillingService,
} from "../services/nationalBillingService.ts";
import type { NationalJurisdiction } from "../types/nationalProviderLink.ts";
import { rejectNationalPortalSecretsInBody } from "../utils/nationalBillingRequestGuard.ts";

const router = new Router();

const professionalGuard = requireRole([
  "pharmacist",
  "pharmacy_manager",
  "doctor",
  "nurse",
]);

function auditCtx(ctx: Context) {
  return {
    ipAddress: ctx.request.ip,
    userAgent: ctx.request.headers.get("user-agent") ?? undefined,
  };
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof NationalBillingServiceError) {
    ctx.response.status = err.status;
    ctx.response.type = "json";
    ctx.response.body = { error: err.message, code: err.code };
    return;
  }
  console.error("[nationalBilling]", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

function requireTenantActor(ctx: Context) {
  const actor = buildPrescriptionActor(ctx);
  if (!actor) {
    ctx.response.status = 403;
    ctx.response.type = "json";
    ctx.response.body = {
      error: "Active professional workspace required",
      code: "missing_active_context",
    };
    return null;
  }
  return actor;
}

export function getNationalBillingStatusHandler(
  service: NationalBillingService = nationalBillingService,
) {
  return async (ctx: RouterContext<"/api/national-billing/status">): Promise<void> => {
    const actor = requireTenantActor(ctx);
    if (!actor) return;
    try {
      service.assertProfessionalRole(actor.role);
      const link = await service.getStatus(actor.tenantId);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { link };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function postNationalBillingLinkHandler(
  service: NationalBillingService = nationalBillingService,
) {
  return async (ctx: RouterContext<"/api/national-billing/link">): Promise<void> => {
    const user = (ctx.state as { user?: { id?: string } }).user;
    if (!user?.id) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    const actor = requireTenantActor(ctx);
    if (!actor) return;

    let body: Record<string, unknown>;
    try {
      body = await ctx.request.body({ type: "json" }).value as Record<
        string,
        unknown
      >;
    } catch {
      ctx.response.status = 400;
      ctx.response.body = { error: "Invalid JSON" };
      return;
    }
    if (!rejectNationalPortalSecretsInBody(ctx, body)) return;

    const jurisdiction = body.jurisdiction === "FR" ? "FR" : "LU";
    const nationalProviderId = typeof body.nationalProviderId === "string"
      ? body.nationalProviderId
      : typeof body.national_provider_id === "string"
        ? body.national_provider_id
        : "";
    const nationalEstablishmentId =
      typeof body.nationalEstablishmentId === "string"
        ? body.nationalEstablishmentId
        : typeof body.national_establishment_id === "string"
          ? body.national_establishment_id
          : null;

    try {
      service.assertProfessionalRole(actor.role);
      const link = await service.requestLink({
        tenantId: actor.tenantId,
        actorUserId: user.id,
        jurisdiction: jurisdiction as NationalJurisdiction,
        nationalProviderId,
        nationalEstablishmentId,
        ...auditCtx(ctx),
      });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { link };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

const superadminGuard = requireRole(["superadmin"]);

export function postNationalBillingAdminVerifyHandler(
  service: NationalBillingService = nationalBillingService,
) {
  return async (
    ctx: RouterContext<"/api/national-billing/admin/verify">,
  ): Promise<void> => {
    const user = (ctx.state as { user?: { id?: string } }).user;
    if (!user?.id) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    let body: Record<string, unknown>;
    try {
      body = await ctx.request.body({ type: "json" }).value as Record<
        string,
        unknown
      >;
    } catch {
      ctx.response.status = 400;
      ctx.response.body = { error: "Invalid JSON" };
      return;
    }
    if (!rejectNationalPortalSecretsInBody(ctx, body)) return;

    const tenantId = typeof body.tenantId === "string"
      ? body.tenantId.trim()
      : "";
    if (!tenantId) {
      ctx.response.status = 400;
      ctx.response.body = { error: "tenantId is required" };
      return;
    }

    const notes = typeof body.notes === "string" ? body.notes : null;

    try {
      const link = await service.adminVerify({
        tenantId,
        actorUserId: user.id,
        notes,
        ...auditCtx(ctx),
      });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { link };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get(
  "/api/national-billing/status",
  professionalGuard,
  getNationalBillingStatusHandler(),
);
router.post(
  "/api/national-billing/link",
  professionalGuard,
  postNationalBillingLinkHandler(),
);
router.post(
  "/api/national-billing/admin/verify",
  superadminGuard,
  postNationalBillingAdminVerifyHandler(),
);

export const nationalBillingRoutes = router;
