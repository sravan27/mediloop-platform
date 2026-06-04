/**
 * PR 7 — Finance / superadmin reconciliation reporting (read-only).
 */

import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { recordAuditEvent, clientIpForAudit } from "../../auth/services/auditEventService.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import {
  reconciliationReportService,
  ReconciliationReportService,
} from "../services/reconciliationReportService.ts";
import type { ReconciliationReportFilters } from "../types/reconciliationReport.ts";

const router = new Router();

type JwtUser = { id?: string; role?: string };

const PLATFORM_ROLES = new Set(["superadmin", "billing_admin"]);
const TENANT_ROLES = new Set([
  "pharmacy_owner",
  "pharmacist",
  "pharmacy_manager",
]);

export type ReconciliationAccess =
  | { scope: "platform"; userId: string; role: string }
  | { scope: "tenant"; userId: string; role: string; pharmacyTenantId: string };

export function resolveReconciliationAccess(ctx: Context): ReconciliationAccess | null {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) return null;

  const role = (user.role || "").toLowerCase();
  if (PLATFORM_ROLES.has(role)) {
    return { scope: "platform", userId: user.id, role };
  }

  if (TENANT_ROLES.has(role)) {
    const activeContext = ctx.state.activeContext as
      | ResolvedActiveContext
      | undefined;
    const tenantId = activeContext?.tenantId;
    if (!tenantId) return null;
    return {
      scope: "tenant",
      userId: user.id,
      role,
      pharmacyTenantId: tenantId,
    };
  }

  return null;
}

function denyAccess(ctx: Context): void {
  ctx.response.status = 403;
  ctx.response.body = {
    error: "Forbidden",
    message:
      "Reconciliation reports require superadmin, billing_admin, or pharmacy tenant access",
  };
}

function parseFilters(url: URL): ReconciliationReportFilters {
  let limit = parseInt(url.searchParams.get("limit") || "100", 10);
  let offset = parseInt(url.searchParams.get("offset") || "0", 10);
  if (Number.isNaN(limit) || limit < 1) limit = 100;
  if (limit > 500) limit = 500;
  if (Number.isNaN(offset) || offset < 0) offset = 0;

  const manualReviewOnly =
    url.searchParams.get("manualReviewOnly") === "1" ||
    url.searchParams.get("manual_review_only") === "true";
  const unresolvedOnly =
    url.searchParams.get("unresolvedOnly") === "1" ||
    url.searchParams.get("unresolved_only") === "true";

  return {
    from: url.searchParams.get("from") || url.searchParams.get("dateFrom"),
    to: url.searchParams.get("to") || url.searchParams.get("dateTo"),
    pharmacyTenantId: url.searchParams.get("pharmacyTenantId") ||
      url.searchParams.get("pharmacy_tenant_id"),
    ledgerStatus: url.searchParams.get("status") ||
      url.searchParams.get("ledgerStatus"),
    manualReviewOnly,
    unresolvedOnly,
    limit,
    offset,
  };
}

function resolveTenantScope(
  access: ReconciliationAccess,
  filters: ReconciliationReportFilters,
): { forcedTenantId?: string; error?: string } {
  if (access.scope === "platform") {
    return {};
  }

  if (
    filters.pharmacyTenantId &&
    filters.pharmacyTenantId !== access.pharmacyTenantId
  ) {
    return { error: "cross_tenant_forbidden" };
  }

  return { forcedTenantId: access.pharmacyTenantId };
}

async function auditRead(
  ctx: Context,
  userId: string,
  action: string,
  metadata: Record<string, unknown>,
): Promise<void> {
  try {
    const xff = ctx.request.headers.get("x-forwarded-for");
    const ip = clientIpForAudit(xff?.split(",")[0]?.trim() ?? null);
    await recordAuditEvent({
      userId,
      action,
      resourceType: "PaymentReconciliationReport",
      outcome: "success",
      ipAddress: ip,
      metadata,
    });
  } catch {
    /* audit must not block read-only reporting */
  }
}

export function reconciliationReportHandler(
  service: ReconciliationReportService = reconciliationReportService,
) {
  return async (ctx: Context) => {
    const access = resolveReconciliationAccess(ctx);
    if (!access) {
      denyAccess(ctx);
      return;
    }

    const filters = parseFilters(new URL(ctx.request.url));
    const scope = resolveTenantScope(access, filters);
    if (scope.error) {
      ctx.response.status = 403;
      ctx.response.body = {
        error: "Forbidden",
        message: "Pharmacy users may only view their own tenant reconciliation data",
      };
      return;
    }

    const result = await service.getReport(filters, {
      forcedTenantId: scope.forcedTenantId ?? null,
    });

    await auditRead(ctx, access.userId, "admin.reconciliation.report", {
      scope: access.scope,
      count: result.count,
      filters: result.filters,
    });

    ctx.response.status = 200;
    ctx.response.body = result;
  };
}

export function manualReviewQueueHandler(
  service: ReconciliationReportService = reconciliationReportService,
) {
  return async (ctx: Context) => {
    const access = resolveReconciliationAccess(ctx);
    if (!access) {
      denyAccess(ctx);
      return;
    }

    const url = new URL(ctx.request.url);
    const filters = parseFilters(url);
    const scope = resolveTenantScope(access, filters);
    if (scope.error) {
      ctx.response.status = 403;
      ctx.response.body = {
        error: "Forbidden",
        message: "Pharmacy users may only view their own tenant reconciliation data",
      };
      return;
    }

    const result = await service.getManualReviewQueue(filters, {
      forcedTenantId: scope.forcedTenantId ?? null,
    });

    await auditRead(ctx, access.userId, "admin.reconciliation.manual_review_queue", {
      scope: access.scope,
      count: result.count,
    });

    ctx.response.status = 200;
    ctx.response.body = result;
  };
}

export function unresolvedDifferencesHandler(
  service: ReconciliationReportService = reconciliationReportService,
) {
  return async (ctx: Context) => {
    const access = resolveReconciliationAccess(ctx);
    if (!access) {
      denyAccess(ctx);
      return;
    }

    const filters = parseFilters(new URL(ctx.request.url));
    const scope = resolveTenantScope(access, filters);
    if (scope.error) {
      ctx.response.status = 403;
      ctx.response.body = {
        error: "Forbidden",
        message: "Pharmacy users may only view their own tenant reconciliation data",
      };
      return;
    }

    const result = await service.getUnresolvedDifferences(filters, {
      forcedTenantId: scope.forcedTenantId ?? null,
    });

    await auditRead(ctx, access.userId, "admin.reconciliation.unresolved", {
      scope: access.scope,
      count: result.count,
    });

    ctx.response.status = 200;
    ctx.response.body = result;
  };
}

export function dailySnapshotsHandler(
  service: ReconciliationReportService = reconciliationReportService,
) {
  return async (ctx: Context) => {
    const access = resolveReconciliationAccess(ctx);
    if (!access || access.scope !== "platform") {
      denyAccess(ctx);
      return;
    }

    const url = new URL(ctx.request.url);
    const limit = parseInt(url.searchParams.get("limit") || "30", 10);
    const snapshots = await service.listDailySnapshots(
      Number.isFinite(limit) ? limit : 30,
    );

    ctx.response.status = 200;
    ctx.response.body = { snapshots };
  };
}

router.get("/api/admin/reconciliation/report", reconciliationReportHandler());
router.get(
  "/api/admin/reconciliation/manual-review-queue",
  manualReviewQueueHandler(),
);
router.get(
  "/api/admin/reconciliation/unresolved",
  unresolvedDifferencesHandler(),
);
router.get(
  "/api/admin/reconciliation/snapshots",
  dailySnapshotsHandler(),
);

export const reconciliationReportRoutes = router;
