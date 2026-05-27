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
import {
  buildRefillSchedulingInput,
  computeRefillSchedulingHint,
  type RefillSchedulingPreviewBody,
} from "../scheduling/refillScheduling.ts";
import {
  buildPlanReminderVisibility,
  buildReminderVisibilityMap,
} from "../services/recurringPlanReminderVisibility.ts";
import { assertActorCanReadRecurringPlan } from "../services/recurringPlanAccess.ts";
import { patientRefillRequestService } from "../services/patientRefillRequestService.ts";

const PRESCRIBER_ROLES = ["doctor", "veterinarian"];
const PLAN_READER_ROLES = ["patient", "doctor", "veterinarian", "superadmin"];
const patientGuard = requireRole(["patient"]);

const router = new Router();
const prescriberGuard = requireRole(PRESCRIBER_ROLES);
const planReaderGuard = requireRole(PLAN_READER_ROLES);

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
      assertActorCanReadRecurringPlan(actor, plan, prescription);
      if (!prescription) {
        ctx.response.status = 404;
        ctx.response.type = "json";
        ctx.response.body = { error: "Prescription not found" };
        return;
      }
      const item = await prescriptionRepository.findItemById(
        plan.prescriptionItemId,
      );
      const anchorDate = prescription.signedAt?.slice(0, 10) ?? plan.startDate;
      const schedulingHint = computeRefillSchedulingHint(
        buildRefillSchedulingInput({
          item: item ?? {
            prescribedQuantity: 0,
            structuredDosage: null,
            doseAmount: null,
            frequencyPerDay: null,
            boxSize: null,
          },
          anchorDate,
          plan: {
            cycleType: plan.cycleType,
            cycleDays: plan.cycleDays,
            startDate: plan.startDate,
          },
        }),
      );
      const reminderVisibility = buildPlanReminderVisibility({
        plan,
        item,
        prescription,
      });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { plan, reminderVisibility, schedulingHint };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// GET /api/prescriptions/:prescriptionId/items/:itemId/recurring-plan
//
// Frontend PR 1: lightweight lookup so the doctor's prescription
// detail page can render an "active recurring plan" strip per item
// without exposing the plan-id discovery problem to the client.
//
// This is intentionally SELECT-only — no service logic, no mutation,
// no outbox, no audit. The handler:
//   1. Loads the prescription (404 to avoid existence leak on
//      tenant mismatch).
//   2. Confirms the item belongs to it.
//   3. Hits `recurringPlanRepository.findActiveByItemId` (the same
//      partial-unique-index-backed lookup the reminder sweep uses).
//   4. Returns `{ plan }` or `{ plan: null }`.
// ---------------------------------------------------------------------------

export function getActivePlanForItemHandler() {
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
      const { prescriptionRepository } = await import(
        "../repositories/prescriptionRepository.ts"
      );
      const prescription = await prescriptionRepository.findById(
        ctx.params.prescriptionId ?? "",
      );
      // Tenant-scope: 404 (not 403) on miss to avoid existence leak.
      if (
        !prescription ||
        prescription.professionalTenantId !== actor.tenantId
      ) {
        ctx.response.status = 404;
        ctx.response.type = "json";
        ctx.response.body = {
          error: "Prescription not found.",
          code: "prescription_not_found",
        };
        return;
      }

      const item = await prescriptionRepository.findItemById(
        ctx.params.itemId ?? "",
      );
      if (!item || item.prescriptionId !== prescription.id) {
        ctx.response.status = 404;
        ctx.response.type = "json";
        ctx.response.body = {
          error: "Prescription item not found.",
          code: "prescription_item_not_found",
        };
        return;
      }

      const plan = await recurringPlanRepository.findActiveByItemId(item.id);
      const anchorDate = prescription.signedAt?.slice(0, 10) ??
        plan?.startDate ??
        new Date().toISOString().slice(0, 10);
      const schedulingHint = computeRefillSchedulingHint(
        buildRefillSchedulingInput({
          item,
          anchorDate,
          plan: plan
            ? {
              cycleType: plan.cycleType,
              cycleDays: plan.cycleDays,
              startDate: plan.startDate,
            }
            : null,
        }),
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = {
        plan: plan ?? null,
        schedulingHint,
      };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// POST /api/prescriptions/:prescriptionId/items/:itemId/refill-scheduling-preview
//
// Read-only scheduling hint for create-plan UI (no plan row required).
// ---------------------------------------------------------------------------

export function refillSchedulingPreviewHandler() {
  return async (
    ctx: RouterContext<
      "/api/prescriptions/:prescriptionId/items/:itemId/refill-scheduling-preview"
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
      const { prescriptionRepository } = await import(
        "../repositories/prescriptionRepository.ts"
      );
      const prescription = await prescriptionRepository.findById(
        ctx.params.prescriptionId ?? "",
      );
      if (
        !prescription ||
        prescription.professionalTenantId !== actor.tenantId
      ) {
        ctx.response.status = 404;
        ctx.response.type = "json";
        ctx.response.body = {
          error: "Prescription not found.",
          code: "prescription_not_found",
        };
        return;
      }

      const item = await prescriptionRepository.findItemById(
        ctx.params.itemId ?? "",
      );
      if (!item || item.prescriptionId !== prescription.id) {
        ctx.response.status = 404;
        ctx.response.type = "json";
        ctx.response.body = {
          error: "Prescription item not found.",
          code: "prescription_item_not_found",
        };
        return;
      }

      const body = await readJsonBody<RefillSchedulingPreviewBody>(ctx);
      const anchorDate = body.anchorDate?.slice(0, 10) ??
        body.startDate?.slice(0, 10) ??
        prescription.signedAt?.slice(0, 10) ??
        new Date().toISOString().slice(0, 10);

      const schedulingHint = computeRefillSchedulingHint(
        buildRefillSchedulingInput({
          item,
          anchorDate,
          preview: body,
        }),
      );

      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { schedulingHint };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// GET /api/recurring-plans
//
// Frontend PR 3: role-aware list endpoint.
//   - patient → plans where `patient_id = actor.userId`
//   - doctor / veterinarian → plans in the prescriber's tenant (joined
//     through `prescriptions.professional_tenant_id`)
//   - superadmin → unrestricted (operational read)
//
// Optional query params: `status` (RecurringPlanStatus), `limit` (1-200).
// SELECT-only — no service logic, no writes, no outbox, no audit.
// ---------------------------------------------------------------------------

const ALL_PLAN_STATUSES: readonly string[] = [
  "active",
  "paused",
  "ended",
  "cancelled",
];

function parseLimit(raw: string | null, fallback: number, max: number): number {
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(n, max);
}

export function listPlansForActorHandler() {
  return async (ctx: Context): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const sp = ctx.request.url.searchParams;
      const statusParam = sp.get("status");
      const status = statusParam && ALL_PLAN_STATUSES.includes(statusParam)
        ? (statusParam as "active" | "paused" | "ended" | "cancelled")
        : undefined;
      const limit = parseLimit(sp.get("limit"), 50, 200);

      const role = actor.role.toLowerCase();
      let plans;
      if (role === "patient") {
        plans = await recurringPlanRepository.listByPatient(actor.userId, {
          status,
          limit,
        });
      } else if (role === "doctor" || role === "veterinarian") {
        if (!actor.tenantId) {
          // Active prescribing tenant required for tenant-scoped read.
          ctx.response.status = 400;
          ctx.response.type = "json";
          ctx.response.body = {
            error: "Active tenant context required.",
            code: "active_tenant_required",
          };
          return;
        }
        plans = await recurringPlanRepository.listForPrescribingTenant(
          actor.tenantId,
          { status, limit },
        );
      } else if (role === "superadmin") {
        // Platform reads — surface the patient's-view subset so we
        // can't accidentally expose other tenants' plans here. The
        // superadmin operates against a specific patient by passing
        // `?patientId=...` (no patient filter ⇒ 400, to keep the
        // existence-leak surface tiny).
        const patientId = sp.get("patientId");
        if (!patientId) {
          ctx.response.status = 400;
          ctx.response.type = "json";
          ctx.response.body = {
            error: "patientId query parameter required for superadmin reads.",
            code: "patient_id_required",
          };
          return;
        }
        plans = await recurringPlanRepository.listByPatient(patientId, {
          status,
          limit,
        });
      } else {
        ctx.response.status = 403;
        ctx.response.type = "json";
        ctx.response.body = {
          error: "Your role cannot list recurring plans.",
          code: "role_cannot_list_plans",
        };
        return;
      }

      const { prescriptionRepository } = await import(
        "../repositories/prescriptionRepository.ts"
      );
      const visibilityByPlanId = await buildReminderVisibilityMap(
        plans,
        prescriptionRepository,
      );
      const plansWithVisibility = plans.map((plan) => ({
        ...plan,
        reminderVisibility: visibilityByPlanId.get(plan.id)!,
      }));

      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { plans: plansWithVisibility };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// POST /api/recurring-plans/:planId/request-refill — patient convenience
// ---------------------------------------------------------------------------

export function requestRefillForPlanHandler() {
  return async (
    ctx: RouterContext<"/api/recurring-plans/:planId/request-refill">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const body = await readJsonBody<{ pharmacyTenantId?: string | null }>(ctx);
      const planId = ctx.params.planId ?? "";
      const request = await patientRefillRequestService.create(actor, {
        recurringPlanId: planId,
        pharmacyTenantId: body.pharmacyTenantId,
      });
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = { request };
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
// Frontend PR 3 — role-aware list. Must be declared BEFORE the
// `/:planId` route or Oak greedy-matches the literal "?" path.
router.get(
  "/api/recurring-plans",
  planReaderGuard,
  listPlansForActorHandler(),
);
router.get(
  "/api/recurring-plans/:planId",
  planReaderGuard,
  getPlanHandler(),
);
router.post(
  "/api/recurring-plans/:planId/request-refill",
  patientGuard,
  requestRefillForPlanHandler(),
);
// Frontend PR 1: doctor-side active-plan lookup per item.
// Pure SELECT — no service logic, no writes, no outbox, no audit.
router.get(
  "/api/prescriptions/:prescriptionId/items/:itemId/recurring-plan",
  prescriberGuard,
  getActivePlanForItemHandler(),
);
router.post(
  "/api/prescriptions/:prescriptionId/items/:itemId/refill-scheduling-preview",
  prescriberGuard,
  refillSchedulingPreviewHandler(),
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
