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

export interface ApiRefillRequest {
  id: string;
  recurringPlanId: string;
  prescriptionItemId: string;
  patientId: string;
  triggeredBy: RefillTriggeredBy;
  status: RefillRequestStatus;
  pharmacyTenantId: string | null;
  resultingOrderId: string | null;
  doctorDecisionUserId: string | null;
  doctorDecisionAt: string | null;
  doctorRejectionReason: string | null;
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
