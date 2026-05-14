/**
 * Frontend PR 3 — adherence read-only routes.
 *
 *   GET /api/adherence/plans/:planId/latest
 *        Most recent snapshot for the plan, or `null` if none.
 *
 *   GET /api/adherence/plans/:planId/snapshots
 *        Last N snapshots, newest first (default 10, max 50).
 *
 * Both endpoints are STRICTLY SELECT-only:
 *   - no service logic
 *   - no writes
 *   - no outbox emission
 *   - no audit side-effects
 *
 * Visibility
 * ----------
 * The adherence engine writes a snapshot per (recurring_plan, event).
 * A snapshot is visible to:
 *
 *   - the patient whose `patient_id` matches the plan
 *   - any doctor/vet in the prescribing tenant
 *     (`prescriptions.professional_tenant_id`)
 *   - superadmins (platform read)
 *
 * Anyone else gets a tenant-/patient-scoped 404 instead of 403 —
 * existence-leak hardening matches the rest of the prescriptions
 * + pharmacy modules.
 *
 * The handler resolves visibility once (load the plan + its
 * prescription) and reuses the verdict for both endpoints. Snapshots
 * are bound to one plan, so a single plan-level check is sufficient.
 */

import { type Context, Router, type RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { adherenceSnapshotRepository } from "../repositories/adherenceSnapshotRepository.ts";
import { recurringPlanRepository } from "../../prescriptions/repositories/recurringPlanRepository.ts";
import { prescriptionRepository } from "../../prescriptions/repositories/prescriptionRepository.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../prescriptions/services/prescriptionService.ts";

const READER_ROLES = ["patient", "doctor", "veterinarian", "superadmin"];

const router = new Router();
const readerGuard = requireRole(READER_ROLES);

function buildActor(ctx: Context): PrescriptionActor | null {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;
  if (!user?.id) return null;
  return {
    userId: user.id,
    role: user.role ?? "",
    tenantId: active?.tenantId ?? "",
    membershipId: active?.membershipId ?? "",
    ipAddress: ctx.request.ip ?? undefined,
    userAgent: ctx.request.headers.get("user-agent") ?? undefined,
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof PrescriptionServiceError) {
    ctx.response.status = err.status;
    ctx.response.type = "json";
    ctx.response.body = {
      error: err.message,
      code: err.code,
      details: err.details,
    };
    return;
  }
  console.error("[adherenceReadsRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

/**
 * Resolve and authorise access to a plan for the current actor.
 * Returns the plan when visible, otherwise writes the 404 envelope
 * onto `ctx` and returns null so the caller can early-out.
 */
async function resolvePlanForActor(
  ctx: Context,
  actor: PrescriptionActor,
  planId: string,
) {
  const plan = await recurringPlanRepository.findById(planId);
  if (!plan) {
    ctx.response.status = 404;
    ctx.response.type = "json";
    ctx.response.body = {
      error: "Recurring plan does not exist.",
      code: "plan_not_found",
    };
    return null;
  }
  const role = actor.role.toLowerCase();
  if (role === "patient") {
    if (plan.patientId !== actor.userId) {
      ctx.response.status = 404;
      ctx.response.type = "json";
      ctx.response.body = {
        error: "Recurring plan does not exist.",
        code: "plan_not_found",
      };
      return null;
    }
  } else if (role === "doctor" || role === "veterinarian") {
    const prescription = await prescriptionRepository.findById(
      plan.prescriptionId,
    );
    if (
      !prescription ||
      prescription.professionalTenantId !== actor.tenantId
    ) {
      ctx.response.status = 404;
      ctx.response.type = "json";
      ctx.response.body = {
        error: "Recurring plan does not exist.",
        code: "plan_not_found",
      };
      return null;
    }
  } else if (role !== "superadmin") {
    ctx.response.status = 404;
    ctx.response.type = "json";
    ctx.response.body = {
      error: "Recurring plan does not exist.",
      code: "plan_not_found",
    };
    return null;
  }
  return plan;
}

// ---------------------------------------------------------------------------
// GET /api/adherence/plans/:planId/latest
// ---------------------------------------------------------------------------

export function getLatestSnapshotHandler() {
  return async (
    ctx: RouterContext<"/api/adherence/plans/:planId/latest">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const planId = ctx.params.planId ?? "";
      const plan = await resolvePlanForActor(ctx, actor, planId);
      if (!plan) return;

      const snapshot = await adherenceSnapshotRepository.latestForPlan(planId);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { snapshot: snapshot ?? null };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// GET /api/adherence/plans/:planId/snapshots
// ---------------------------------------------------------------------------

function parseSnapshotsLimit(raw: string | null): number {
  if (!raw) return 10;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n <= 0) return 10;
  return Math.min(n, 50);
}

export function listSnapshotsHandler() {
  return async (
    ctx: RouterContext<"/api/adherence/plans/:planId/snapshots">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const planId = ctx.params.planId ?? "";
      const plan = await resolvePlanForActor(ctx, actor, planId);
      if (!plan) return;

      const limit = parseSnapshotsLimit(ctx.request.url.searchParams.get("limit"));
      const snapshots = await adherenceSnapshotRepository.listForPlan(
        planId,
        { limit },
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { snapshots };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get(
  "/api/adherence/plans/:planId/latest",
  readerGuard,
  getLatestSnapshotHandler(),
);
router.get(
  "/api/adherence/plans/:planId/snapshots",
  readerGuard,
  listSnapshotsHandler(),
);

export const adherenceReadsRoutes = router;
