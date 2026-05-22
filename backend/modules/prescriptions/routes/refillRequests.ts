/**
 * Phase 2 PR 9 — refill-request routes.
 *
 *   POST /api/refill-requests                   patient-triggered create
 *   GET  /api/refill-requests/:id               read (patient or prescriber)
 *   POST /api/refill-requests/:id/approve       doctor / vet approves
 *                                                + auto-routes to pharmacy
 *   POST /api/refill-requests/:id/reject        doctor / vet rejects
 *
 * Auth model
 * ----------
 * - Patient routes: `patient` role + active patient context.
 * - Approve / reject: `doctor` | `veterinarian` + active prescriber
 *   tenant matching the prescription's professional_tenant_id
 *   (enforced inside `RefillApprovalService`).
 *
 * System-triggered refill requests
 * --------------------------------
 * `RefillReminderService.runSweep()` creates these from the cron
 * (not in scope for PR 9); they share the same lifecycle from
 * `pending_doctor_approval` onward and are decided through the
 * approve / reject endpoints here.
 */

import { type Context, Router, type RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { RefillApprovalService } from "../services/refillApprovalService.ts";
import {
  refillRequestRepository,
} from "../repositories/refillRequestRepository.ts";
import {
  recurringPlanRepository,
} from "../repositories/recurringPlanRepository.ts";
import {
  prescriptionRepository,
} from "../repositories/prescriptionRepository.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import { patientRefillRequestService } from "../services/patientRefillRequestService.ts";
import { toPatientVisibleRefillRequest } from "../adapters/refillRequestPatientWire.ts";
import { refillReviewService } from "../services/refillReviewService.ts";
import type {
  RefillClinicalHoldBody,
  RefillReviewTriggeredByFilter,
  RefillReviewUrgency,
} from "../types/refillReview.ts";
import { ALL_REFILL_REQUEST_REVIEW_STATUSES } from "../types/statuses.ts";
import type { RefillRequestReviewStatus } from "../types/statuses.ts";
import type { PrescriptionActor } from "../services/prescriptionService.ts";
import type {
  ApproveRefillBody,
  CreateRefillRequestBody,
  RefillRequest,
  RejectRefillBody,
} from "../types/index.ts";

const router = new Router();
const prescriberGuard = requireRole(["doctor", "veterinarian"]);
const patientGuard = requireRole(["patient"]);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requireRefillRequestIdParam(id: string | undefined): string {
  const trimmed = id?.trim() ?? "";
  if (!UUID_RE.test(trimmed)) {
    throw PrescriptionServiceError.notFound(
      "refill_request_not_found",
      "Refill request does not exist.",
    );
  }
  return trimmed;
}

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
  const message = err instanceof Error ? err.message : String(err);
  console.error("[refillRequestsRoutes] unexpected error:", err);
  const migrationHint = /review_status|follow_up_requested_at|manual_review_required_at|last_reminder_/
      .test(message)
    ? " Apply migrations 104–105 on the API database (see backend/scripts/apply-refill-request-review-state-migration.ts)."
    : "";
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    code: "internal_error",
    ...(Deno.env.get("NODE_ENV") === "development"
      ? { detail: message + migrationHint }
      : {}),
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

let approvalSvcInstance: RefillApprovalService | null = null;
function defaultApprovalService(): RefillApprovalService {
  if (!approvalSvcInstance) approvalSvcInstance = new RefillApprovalService();
  return approvalSvcInstance;
}

// ---------------------------------------------------------------------------
// POST /api/refill-requests — patient creates a refill request
// ---------------------------------------------------------------------------

export function createPatientRequestHandler() {
  return async (ctx: Context): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const body = await readJsonBody<CreateRefillRequestBody>(ctx);
      if (!body.recurringPlanId) {
        throw PrescriptionServiceError.badRequest(
          "missing_plan_id",
          "recurringPlanId is required.",
        );
      }
      const created = await patientRefillRequestService.create(actor, {
        recurringPlanId: body.recurringPlanId,
        pharmacyTenantId: body.pharmacyTenantId,
      });
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = {
        request: toPatientVisibleRefillRequest(created),
      };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// GET /api/refill-requests — role-aware list (Frontend PR 3)
//
//   - patient → `patient_id = actor.userId`
//   - doctor / vet → tenant-scoped via prescription join
//   - superadmin → requires `?patientId=...` to keep the existence
//                  surface minimal
//
// Optional query params: `status`, `recurringPlanId`, `limit` (1-200).
// SELECT-only.
// ---------------------------------------------------------------------------

const ALL_REFILL_STATUSES: readonly string[] = [
  "pending_doctor_approval",
  "approved",
  "rejected",
  "sent_to_pharmacy",
  "cancelled",
  "fulfilled",
];

function parseRefillLimit(
  raw: string | null,
  fallback: number,
  max: number,
): number {
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(n, max);
}

export function listRefillRequestsForActorHandler() {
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
      const status = statusParam && ALL_REFILL_STATUSES.includes(statusParam)
        ? (statusParam as
          | "pending_doctor_approval"
          | "approved"
          | "rejected"
          | "sent_to_pharmacy"
          | "cancelled"
          | "fulfilled")
        : undefined;
      const recurringPlanId = sp.get("recurringPlanId") ?? undefined;
      const limit = parseRefillLimit(sp.get("limit"), 50, 200);

      const role = actor.role.toLowerCase();
      let requests;
      if (role === "patient") {
        requests = await refillRequestRepository.listByPatient(actor.userId, {
          status,
          limit,
        });
        // Patient-side `recurringPlanId` filter: trim in-memory rather
        // than adding a new repo overload — list is already bounded by
        // `limit` and `patient_id`.
        if (recurringPlanId) {
          requests = requests.filter(
            (r) => r.recurringPlanId === recurringPlanId,
          );
        }
      } else if (role === "doctor" || role === "veterinarian") {
        if (!actor.tenantId) {
          ctx.response.status = 400;
          ctx.response.type = "json";
          ctx.response.body = {
            error: "Active tenant context required.",
            code: "active_tenant_required",
          };
          return;
        }
        requests = await refillRequestRepository.listForPrescribingTenant(
          actor.tenantId,
          { status, recurringPlanId, limit },
        );
      } else if (role === "superadmin") {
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
        requests = await refillRequestRepository.listByPatient(patientId, {
          status,
          limit,
        });
        if (recurringPlanId) {
          requests = requests.filter(
            (r) => r.recurringPlanId === recurringPlanId,
          );
        }
      } else {
        ctx.response.status = 403;
        ctx.response.type = "json";
        ctx.response.body = {
          error: "Your role cannot list refill requests.",
          code: "role_cannot_list_refill",
        };
        return;
      }

      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = {
        requests: role === "patient" || role === "superadmin"
          ? requests.map(toPatientVisibleRefillRequest)
          : requests,
      };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// Doctor review workspace (enriched reads + clinical holds)
// ---------------------------------------------------------------------------

const REVIEW_URGENCY = new Set(["overdue", "due_soon", "routine"]);
const REVIEW_TRIGGERED = new Set(["patient", "system", "pharmacist"]);

export function listReviewQueueHandler() {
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
      const status = statusParam && ALL_REFILL_STATUSES.includes(statusParam)
        ? (statusParam as RefillRequest["status"])
        : "pending_doctor_approval";
      const urgencyRaw = sp.get("urgency");
      const urgency = urgencyRaw && REVIEW_URGENCY.has(urgencyRaw)
        ? (urgencyRaw as RefillReviewUrgency)
        : undefined;
      const triggeredRaw = sp.get("triggeredBy");
      const triggeredBy = triggeredRaw &&
          REVIEW_TRIGGERED.has(triggeredRaw)
        ? (triggeredRaw as RefillReviewTriggeredByFilter)
        : undefined;
      const manualReviewOnly = sp.get("manualReviewOnly") === "true";
      const followUpOnly = sp.get("followUpOnly") === "true";
      const pendingReviewOnly = sp.get("pendingReviewOnly") === "true";
      const reviewStatusRaw = sp.get("reviewStatus");
      const reviewStatus = reviewStatusRaw &&
          ALL_REFILL_REQUEST_REVIEW_STATUSES.includes(
            reviewStatusRaw as RefillRequestReviewStatus,
          )
        ? (reviewStatusRaw as RefillRequestReviewStatus)
        : undefined;
      const limit = parseRefillLimit(sp.get("limit"), 50, 200);

      const items = await refillReviewService.listReviewQueue(actor, {
        status,
        urgency,
        triggeredBy,
        manualReviewOnly,
        followUpOnly,
        pendingReviewOnly,
        reviewStatus,
        limit,
      });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { items };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function getReviewContextHandler() {
  return async (ctx: Context): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const params = (ctx as unknown as { params?: { id?: string } }).params;
      const requestId = requireRefillRequestIdParam(params?.id);
      const review = await refillReviewService.getReviewContext(
        actor,
        requestId,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { review };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

function clinicalHoldHandler(
  action: "followUp" | "manualReview",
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
      const body = await readJsonBody<RefillClinicalHoldBody>(ctx);
      const params = (ctx as unknown as { params?: { id?: string } }).params;
      const requestId = requireRefillRequestIdParam(params?.id);
      const result = action === "followUp"
        ? await refillReviewService.requestFollowUp(actor, requestId, body)
        : await refillReviewService.flagManualReview(actor, requestId, body);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// GET /api/refill-requests/:id — patient or prescriber
// ---------------------------------------------------------------------------

export function getRequestHandler() {
  return async (
    ctx: RouterContext<"/api/refill-requests/:id">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const requestId = requireRefillRequestIdParam(ctx.params.id);
      const request = await refillRequestRepository.findById(requestId);
      if (!request) {
        throw PrescriptionServiceError.notFound(
          "refill_request_not_found",
          "Refill request does not exist.",
        );
      }
      // Patient sees their own; prescriber/vet sees if same tenant.
      const role = actor.role.toLowerCase();
      if (role === "patient") {
        if (request.patientId !== actor.userId) {
          throw PrescriptionServiceError.notFound(
            "refill_request_not_found",
            "Refill request does not exist.",
          );
        }
      } else if (role === "doctor" || role === "veterinarian") {
        const plan = await recurringPlanRepository.findById(
          request.recurringPlanId,
        );
        const prescription = plan
          ? await prescriptionRepository.findById(plan.prescriptionId)
          : null;
        if (
          !prescription ||
          prescription.professionalTenantId !== actor.tenantId
        ) {
          throw PrescriptionServiceError.notFound(
            "refill_request_not_found",
            "Refill request does not exist.",
          );
        }
      } else {
        // Other roles cannot read refill requests.
        throw PrescriptionServiceError.forbidden(
          "role_cannot_view_refill",
          "Your role cannot view refill requests.",
        );
      }
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = {
        request: role === "patient"
          ? toPatientVisibleRefillRequest(request)
          : request,
      };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// POST /api/refill-requests/:id/approve — doctor / vet
// ---------------------------------------------------------------------------

export function approveHandler(service?: RefillApprovalService) {
  return async (
    ctx: RouterContext<"/api/refill-requests/:id/approve">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const body = await readJsonBody<ApproveRefillBody>(ctx);
      const resolved = service ?? defaultApprovalService();
      const result = await resolved.approveRequest(
        actor,
        requireRefillRequestIdParam(ctx.params.id),
        body,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// POST /api/refill-requests/:id/reject — doctor / vet
// ---------------------------------------------------------------------------

export function rejectHandler(service?: RefillApprovalService) {
  return async (
    ctx: RouterContext<"/api/refill-requests/:id/reject">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const body = await readJsonBody<RejectRefillBody>(ctx);
      const resolved = service ?? defaultApprovalService();
      const result = await resolved.rejectRequest(
        actor,
        requireRefillRequestIdParam(ctx.params.id),
        body,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.post("/api/refill-requests", patientGuard, createPatientRequestHandler());
// Frontend PR 3 — role-aware list. Declared BEFORE the `/:id`
// route to avoid Oak treating the literal path as a param.
router.get(
  "/api/refill-requests",
  requireRole(["patient", "doctor", "veterinarian", "superadmin"]),
  listRefillRequestsForActorHandler(),
);
router.get(
  "/api/refill-requests/review-queue",
  prescriberGuard,
  listReviewQueueHandler(),
);
router.get(
  "/api/refill-requests/:id/review",
  prescriberGuard,
  getReviewContextHandler(),
);
// GET allows patient OR prescriber roles — we authorise in-handler.
router.get(
  "/api/refill-requests/:id",
  requireRole(["patient", "doctor", "veterinarian"]),
  getRequestHandler(),
);
router.post(
  "/api/refill-requests/:id/approve",
  prescriberGuard,
  approveHandler(),
);
router.post(
  "/api/refill-requests/:id/reject",
  prescriberGuard,
  rejectHandler(),
);
router.post(
  "/api/refill-requests/:id/request-follow-up",
  prescriberGuard,
  clinicalHoldHandler("followUp"),
);
router.post(
  "/api/refill-requests/:id/flag-manual-review",
  prescriberGuard,
  clinicalHoldHandler("manualReview"),
);

export const refillRequestRoutes = router;
