import { Context, Router } from "oak";
import { createRateLimiter } from "../../../shared/middleware/rateLimitMiddleware.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  supplierApplicationService,
  type SupplierApplicationService,
} from "../services/supplierApplicationService.ts";
import { clientIpForAudit, recordAuditEvent } from "../../auth/services/auditEventService.ts";

type JwtUser = { id?: string; role?: string; session_id?: string; tenant_id?: string };

const publicRouter = new Router();
const superadminRouter = new Router();

const supplierApplicationRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  keyPrefix: "ratelimit:supplier_application",
  message: "Too many supplier applications. Please try again later.",
});

function routeParams(ctx: Context): Record<string, string> {
  return (ctx as unknown as { params: Record<string, string> }).params ?? {};
}

function requireSuperadmin(ctx: Context): JwtUser | null {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id || (user.role || "").toLowerCase() !== "superadmin") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Forbidden", message: "Only superadmin may access this resource" };
    return null;
  }
  return user;
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof PrescriptionServiceError) {
    ctx.response.status = err.status;
    ctx.response.body = { error: err.message, code: err.code, details: err.details };
    return;
  }
  console.error("[supplier-applications]", err);
  ctx.response.status = 500;
  ctx.response.body = { error: "Internal Server Error", code: "internal_error" };
}

async function parseReviewBody(
  ctx: Context,
): Promise<{ reviewNote: string | null } | null> {
  try {
    const body = await ctx.request.body({ type: "json" }).value as Record<string, unknown>;
    const reviewNote = typeof body.reviewNote === "string" ? body.reviewNote.trim() : null;
    return { reviewNote: reviewNote || null };
  } catch {
    return { reviewNote: null };
  }
}

export function createSupplierApplicationHandlers(
  service: SupplierApplicationService = supplierApplicationService,
) {
  return {
    submit: async (ctx: Context) => {
      try {
        const body = await ctx.request.body({ type: "json" }).value;
        const row = await service.submit(body);
        ctx.response.status = 201;
        ctx.response.body = row;
      } catch (err) {
        writeError(ctx, err);
      }
    },
    listSuperadmin: async (ctx: Context) => {
      const admin = requireSuperadmin(ctx);
      if (!admin) return;
      try {
        ctx.response.body = { items: await service.list() };
      } catch (err) {
        writeError(ctx, err);
      }
    },
    getSuperadmin: async (ctx: Context) => {
      const admin = requireSuperadmin(ctx);
      if (!admin) return;
      try {
        const id = routeParams(ctx).id;
        ctx.response.body = { item: await service.getOrThrow(id) };
      } catch (err) {
        writeError(ctx, err);
      }
    },
    transition: (status:
      | "under_review"
      | "needs_more_info"
      | "approved"
      | "rejected") =>
      async (ctx: Context) => {
        const admin = requireSuperadmin(ctx);
        if (!admin) return;
        const ipAddress = clientIpForAudit(ctx.request.ip);
        try {
          const id = routeParams(ctx).id;
          const body = await parseReviewBody(ctx);
          const item = await service.transitionReview(id, status, admin.id!, body?.reviewNote ?? null);
          await recordAuditEvent({
            userId: admin.id ?? null,
            sessionId: admin.session_id ?? null,
            tenantId: admin.tenant_id ?? null,
            role: admin.role ?? null,
            action: `superadmin.supplier_application.${status}`,
            resourceType: "supplier_application",
            resourceId: id,
            outcome: "success",
            ipAddress,
            metadata: { status, reviewNote: body?.reviewNote ?? null },
          });
          ctx.response.body = { item };
        } catch (err) {
          writeError(ctx, err);
        }
      },
    createTenant: async (ctx: Context) => {
      const admin = requireSuperadmin(ctx);
      if (!admin) return;
      const ipAddress = clientIpForAudit(ctx.request.ip);
      try {
        const id = routeParams(ctx).id;
        const item = await service.createTenant(id, admin.id!);
        await recordAuditEvent({
          userId: admin.id ?? null,
          sessionId: admin.session_id ?? null,
          tenantId: admin.tenant_id ?? null,
          role: admin.role ?? null,
          action: "superadmin.supplier_application.create_tenant",
          resourceType: "supplier_application",
          resourceId: id,
          outcome: "success",
          ipAddress,
          metadata: {
            createdSupplierTenantId: item.createdSupplierTenantId,
            pendingAdminInviteEmail: item.pendingAdminInviteEmail,
          },
        });
        ctx.response.body = { item };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  };
}

const handlers = createSupplierApplicationHandlers();

publicRouter.post(
  "/api/supplier-applications",
  supplierApplicationRateLimiter,
  handlers.submit,
);

superadminRouter.get("/api/superadmin/supplier-applications", handlers.listSuperadmin);
superadminRouter.get("/api/superadmin/supplier-applications/:id", handlers.getSuperadmin);
superadminRouter.post(
  "/api/superadmin/supplier-applications/:id/mark-under-review",
  handlers.transition("under_review"),
);
superadminRouter.post(
  "/api/superadmin/supplier-applications/:id/request-more-info",
  handlers.transition("needs_more_info"),
);
superadminRouter.post(
  "/api/superadmin/supplier-applications/:id/reject",
  handlers.transition("rejected"),
);
superadminRouter.post(
  "/api/superadmin/supplier-applications/:id/approve",
  handlers.transition("approved"),
);
superadminRouter.post(
  "/api/superadmin/supplier-applications/:id/create-tenant",
  handlers.createTenant,
);

export const supplierApplicationPublicRoutes = publicRouter;
export const supplierApplicationSuperadminRoutes = superadminRouter;
