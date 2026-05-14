/**
 * Phase 2 PR 9 — prescriber-driven recurring-plan routes.
 *
 *   POST   /api/prescriptions/:prescriptionId/items/:itemId/recurring-plan
 *          Doctor / vet creates a recurring plan for a signed
 *          prescription item.
 *
 *   GET    /api/recurring-plans/:planId
 *          Read a plan (prescriber + same-tenant doctors/vets).
 *
 *   POST   /api/recurring-plans/:planId/pause
 *   POST   /api/recurring-plans/:planId/resume
 *   POST   /api/recurring-plans/:planId/end
 *   POST   /api/recurring-plans/:planId/cancel
 *          Lifecycle transitions. Pause/Resume/End apply to active
 *          (or paused) plans; cancel is the "wrong-plan-entirely"
 *          escape hatch.
 *
 * All routes require:
 *   - authenticated user
 *   - role guard: doctor | veterinarian
 *   - resolved active tenant context (the prescribing tenant)
 *
 * Business policy lives in `RecurringPlanService`. This file is
 * wiring only: parse params/body, build `PrescriptionActor`,
 * dispatch, render JSON.
 */

import { type Context, Router, type RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { RecurringPlanService } from "../services/recurringPlanService.ts";
import {
  recurringPlanRepository,
} from "../repositories/recurringPlanRepository.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import type { PrescriptionActor } from "../services/prescriptionService.ts";
import type {
  CreateRecurringPlanBody,
  LifecycleTransitionBody,
} from "../types/index.ts";

const PRESCRIBER_ROLES = ["doctor", "veterinarian"];

const router = new Router();
const prescriberGuard = requireRole(PRESCRIBER_ROLES);

function buildActor(ctx: Context): PrescriptionActor | null {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;
  if (!user?.id) return null;

  const tenantId = active?.tenantId ?? "";
  const membershipId = active?.membershipId ?? "";

  const forwarded = ctx.request.headers.get("x-forwarded-for");
  const ipAddress = forwarded?.split(",")[0]?.trim() || ctx.request.ip ||
    undefined;
  const userAgent = ctx.request.headers.get("user-agent") ?? undefined;
  const requestId = ctx.response.headers.get("X-Request-Id") ?? undefined;

  return {
    userId: user.id,
    role: user.role ?? "",
    tenantId,
    membershipId,
    ipAddress,
    userAgent,
    requestId,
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
      requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
    };
    return;
  }
  console.error("[recurringPlansRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function readJsonBody<T>(ctx: Context): Promise<T> {
  const contentLength = ctx.request.headers.get("content-length");
  if (!contentLength || contentLength === "0") return {} as T;
  try {
    const value = await ctx.request.body({ type: "json" }).value;
    return (value ?? {}) as T;
  } catch {
    throw PrescriptionServiceError.badRequest(
      "invalid_json",
      "Request body must be valid JSON.",
    );
  }
}

let serviceInstance: RecurringPlanService | null = null;
function defaultRecurringPlanService(): RecurringPlanService {
  // Lazy singleton; avoids initialising the service (and its
  // estimator → outbox repo chain) at module-import time, which
  // breaks unit tests that don't set up postgres.
  if (!serviceInstance) {
    serviceInstance = new RecurringPlanService();
  }
  return serviceInstance;
}

// ---------------------------------------------------------------------------
// POST /api/prescriptions/:prescriptionId/items/:itemId/recurring-plan
// ---------------------------------------------------------------------------

export function createPlanHandler(service?: RecurringPlanService) {
  return async (
    ctx: RouterContext<
      "/api/prescriptions/:prescriptionId/items/:itemId/recurring-plan"
    >,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const body = await readJsonBody<CreateRecurringPlanBody>(ctx);
      const resolved = service ?? defaultRecurringPlanService();
      const plan = await resolved.createPlan(
        actor,
        ctx.params.prescriptionId ?? "",
        ctx.params.itemId ?? "",
        body,
      );
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = { plan };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// GET /api/recurring-plans/:planId
// ---------------------------------------------------------------------------

export function getPlanHandler() {
  return async (
    ctx: RouterContext<"/api/recurring-plans/:planId">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const plan = await recurringPlanRepository.findById(
        ctx.params.planId ?? "",
      );
      if (!plan) {
        ctx.response.status = 404;
        ctx.response.type = "json";
        ctx.response.body = {
          error: "Recurring plan does not exist.",
          code: "plan_not_found",
        };
        return;
      }
      // Tenant-scope: the GET caller must be in the prescribing
      // tenant. We pass the plan through the service's `pausePlan`
      // pathway's pre-check to enforce this — but since GET has no
      // mutation, do it inline. The service-layer methods handle the
      // tenant check on every mutation, so a successful GET +
      // failing PATCH is impossible.
      // For brevity we re-derive: fetch the prescription, check tenant.
      // (Same code-path as the service helpers.)
      // Importing PrescriptionRepository directly would be cleaner,
      // but we already constructed the service singleton, so let's
      // use a small helper via the repo barrel.
      const { prescriptionRepository } = await import(
        "../repositories/prescriptionRepository.ts"
      );
      const prescription = await prescriptionRepository.findById(
        plan.prescriptionId,
      );
      if (!prescription || prescription.professionalTenantId !== actor.tenantId) {
        // 404 to avoid leaking existence.
        ctx.response.status = 404;
        ctx.response.type = "json";
        ctx.response.body = {
          error: "Recurring plan does not exist.",
          code: "plan_not_found",
        };
        return;
      }
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { plan };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// Lifecycle (pause / resume / end / cancel)
// ---------------------------------------------------------------------------

type LifecycleAction = "pause" | "resume" | "end" | "cancel";

export function lifecycleHandler(
  action: LifecycleAction,
  service?: RecurringPlanService,
) {
  return async (ctx: Context): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const body = await readJsonBody<LifecycleTransitionBody>(ctx);
      const resolved = service ?? defaultRecurringPlanService();
      const params = (ctx as unknown as { params?: { planId?: string } }).params;
      const planId = params?.planId ?? "";
      let plan;
      switch (action) {
        case "pause":
          plan = await resolved.pausePlan(actor, planId);
          break;
        case "resume":
          plan = await resolved.resumePlan(actor, planId);
          break;
        case "end":
          plan = await resolved.endPlan(actor, planId, body.reason ?? null);
          break;
        case "cancel":
          plan = await resolved.cancelPlan(actor, planId, body.reason ?? null);
          break;
      }
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { plan };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.post(
  "/api/prescriptions/:prescriptionId/items/:itemId/recurring-plan",
  prescriberGuard,
  createPlanHandler(),
);
router.get(
  "/api/recurring-plans/:planId",
  prescriberGuard,
  getPlanHandler(),
);
router.post(
  "/api/recurring-plans/:planId/pause",
  prescriberGuard,
  lifecycleHandler("pause"),
);
router.post(
  "/api/recurring-plans/:planId/resume",
  prescriberGuard,
  lifecycleHandler("resume"),
);
router.post(
  "/api/recurring-plans/:planId/end",
  prescriberGuard,
  lifecycleHandler("end"),
);
router.post(
  "/api/recurring-plans/:planId/cancel",
  prescriberGuard,
  lifecycleHandler("cancel"),
);

export const recurringPlanRoutes = router;
