/**
 * Frontend PR 3 — typed read-only client for recurring plans + refill
 * requests.
 *
 *   GET /api/recurring-plans            (new — PR 3, role-aware)
 *   GET /api/recurring-plans/:planId    (re-exported from prescriptionsApi)
 *   GET /api/refill-requests            (new — PR 3, role-aware)
 *
 * `ApiRecurringPlan` / `RecurringPlanStatus` / `RecurringPlanCycleType`
 * already live in `prescriptionsApi.ts` (PR 1) — we re-export them so
 * callers only need one import. `RefillRequest` is a new wire shape
 * introduced here.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import {
  type ApiRecurringPlan,
  PrescriptionsApiError,
  type RecurringPlanCycleType,
  type RecurringPlanStatus,
} from "@/services/prescriptionsApi";

export type {
  ApiRecurringPlan,
  RecurringPlanCycleType,
  RecurringPlanStatus,
};

export type RefillRequestStatus =
  | "pending_doctor_approval"
  | "approved"
  | "rejected"
  | "sent_to_pharmacy"
  | "cancelled"
  | "fulfilled";

export type RefillTriggeredBy = "patient" | "system" | "pharmacist";

export type RefillRequestReviewStatus =
  | "pending_review"
  | "follow_up_requested"
  | "manual_review_required"
  | "approved"
  | "rejected";

export interface ApiRefillRequest {
  id: string;
  recurringPlanId: string;
  prescriptionItemId: string;
  patientId: string;
  triggeredBy: RefillTriggeredBy;
  status: RefillRequestStatus;
  reviewStatus: RefillRequestReviewStatus;
  /** Present on prescriber reads only; omitted for patient-visible responses. */
  reviewNote?: string | null;
  reviewedAt?: string | null;
  pharmacyTenantId: string | null;
  resultingOrderId: string | null;
  doctorDecisionUserId: string | null;
  doctorDecisionAt: string | null;
  doctorRejectionReason: string | null;
  securedArtifactId?: string | null;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Internal fetch helper
// ---------------------------------------------------------------------------

async function fetchJson<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, {
    ...init,
    headers: buildAuthHeaders(
      init?.method && init.method !== "GET"
        ? {
            "Content-Type": "application/json",
            ...(init?.headers as Record<string, string>),
          }
        : (init?.headers as Record<string, string>),
    ),
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    const code = (data.code as string | undefined) ?? "request_failed";
    const message = data.error ?? res.statusText ?? "Request failed.";
    throw new PrescriptionsApiError(res.status, code, message);
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// Endpoints — recurring plans
// ---------------------------------------------------------------------------

export interface ListPlansParams {
  status?: RecurringPlanStatus;
  limit?: number;
  /** Only honoured for `superadmin` actors. */
  patientId?: string;
}

/** POST /api/recurring-plans/:planId/request-refill — patient manual refill. */
export async function createPatientRefillRequest(
  planId: string,
  body: { pharmacyTenantId?: string | null } = {},
): Promise<ApiRefillRequest> {
  const out = await fetchJson<{ request: ApiRefillRequest }>(
    `${MEDILOOP_API_BASE}/api/recurring-plans/${
      encodeURIComponent(planId)
    }/request-refill`,
    { method: "POST", body: JSON.stringify(body) },
  );
  return out.request;
}

export async function listRecurringPlans(
  params: ListPlansParams = {},
): Promise<ApiRecurringPlan[]> {
  const url = new URL(`${MEDILOOP_API_BASE}/api/recurring-plans`);
  if (params.status) url.searchParams.set("status", params.status);
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  if (params.patientId) url.searchParams.set("patientId", params.patientId);
  const body = await fetchJson<{ plans: ApiRecurringPlan[] }>(url.toString(), {
    method: "GET",
  });
  return body.plans;
}

// `getRecurringPlan(planId)` already lives in `prescriptionsApi.ts`;
// re-export it here so PR 3 pages have a single import surface.
export { getRecurringPlan } from "@/services/prescriptionsApi";

// ---------------------------------------------------------------------------
// Endpoints — refill requests
// ---------------------------------------------------------------------------

export interface ListRefillRequestsParams {
  status?: RefillRequestStatus;
  /** Filter to a single plan (handy for the adherence detail page). */
  recurringPlanId?: string;
  limit?: number;
  /** Only honoured for `superadmin` actors. */
  patientId?: string;
}

export async function listRefillRequests(
  params: ListRefillRequestsParams = {},
): Promise<ApiRefillRequest[]> {
  const url = new URL(`${MEDILOOP_API_BASE}/api/refill-requests`);
  if (params.status) url.searchParams.set("status", params.status);
  if (params.recurringPlanId) {
    url.searchParams.set("recurringPlanId", params.recurringPlanId);
  }
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  if (params.patientId) url.searchParams.set("patientId", params.patientId);
  const body = await fetchJson<{ requests: ApiRefillRequest[] }>(
    url.toString(),
    { method: "GET" },
  );
  return body.requests;
}

// ---------------------------------------------------------------------------
// Frontend PR 8 — write actions (prescriber-only)
//
// Backend endpoints (all pre-existing, no drift introduced in this PR):
//
//   POST /api/refill-requests/:id/approve         — doctor/vet approves
//   POST /api/refill-requests/:id/reject          — doctor/vet rejects
//   POST /api/recurring-plans/:planId/pause       — pause reminders
//   POST /api/recurring-plans/:planId/resume      — resume reminders
//   POST /api/recurring-plans/:planId/end         — end-of-treatment
//   POST /api/recurring-plans/:planId/cancel      — cancel ("wrong plan")
//
// All routes are RBAC-guarded server-side to `doctor | veterinarian`
// with a tenant check against `prescriptions.professional_tenant_id`.
// The frontend hides actions for the wrong role, but ALWAYS treats
// the backend as the source of truth — a stale cache that still
// shows a button still receives a 403/404 if the actor lost access.
// ---------------------------------------------------------------------------

export interface ApproveRefillBody {
  /** Optional override at decision time. Required by the backend
   *  if neither the request nor the patient profile carries a
   *  default pharmacy. Leave undefined for the typical case. */
  pharmacyTenantId?: string | null;
}

export interface RejectRefillBody {
  /** Free-form clinical reason; backend requires a non-empty value. */
  reason: string;
}

export interface RefillDecisionResult {
  request: ApiRefillRequest;
  securedArtifactId?: string | null;
  securedRefillMinted?: boolean;
}

/** POST /api/refill-requests/:id/approve */
export async function approveRefillRequest(
  refillRequestId: string,
  body: ApproveRefillBody = {},
): Promise<RefillDecisionResult> {
  return await fetchJson<RefillDecisionResult>(
    `${MEDILOOP_API_BASE}/api/refill-requests/${
      encodeURIComponent(refillRequestId)
    }/approve`,
    { method: "POST", body: JSON.stringify(body) },
  );
}

/** POST /api/refill-requests/:id/reject */
export async function rejectRefillRequest(
  refillRequestId: string,
  body: RejectRefillBody,
): Promise<ApiRefillRequest> {
  const data = await fetchJson<RefillDecisionResult>(
    `${MEDILOOP_API_BASE}/api/refill-requests/${
      encodeURIComponent(refillRequestId)
    }/reject`,
    { method: "POST", body: JSON.stringify(body) },
  );
  return data.request;
}

export interface LifecycleTransitionBody {
  /** Free-form reason captured for End / Cancel; ignored by Pause / Resume. */
  reason?: string | null;
}

export interface LifecycleResult {
  plan: ApiRecurringPlan;
}

async function postPlanLifecycle(
  planId: string,
  action: "pause" | "resume" | "end" | "cancel",
  body: LifecycleTransitionBody = {},
): Promise<ApiRecurringPlan> {
  const data = await fetchJson<LifecycleResult>(
    `${MEDILOOP_API_BASE}/api/recurring-plans/${
      encodeURIComponent(planId)
    }/${action}`,
    { method: "POST", body: JSON.stringify(body) },
  );
  return data.plan;
}

/** POST /api/recurring-plans/:planId/pause */
export async function pauseRecurringPlan(
  planId: string,
): Promise<ApiRecurringPlan> {
  return await postPlanLifecycle(planId, "pause", {});
}

/** POST /api/recurring-plans/:planId/resume */
export async function resumeRecurringPlan(
  planId: string,
): Promise<ApiRecurringPlan> {
  return await postPlanLifecycle(planId, "resume", {});
}

/** POST /api/recurring-plans/:planId/end */
export async function endRecurringPlan(
  planId: string,
  reason?: string | null,
): Promise<ApiRecurringPlan> {
  return await postPlanLifecycle(planId, "end", { reason: reason ?? null });
}

/** POST /api/recurring-plans/:planId/cancel */
export async function cancelRecurringPlan(
  planId: string,
  reason?: string | null,
): Promise<ApiRecurringPlan> {
  return await postPlanLifecycle(planId, "cancel", { reason: reason ?? null });
}
