/**
 * Doctor refill review workspace API client.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import {
  PrescriptionsApiError,
  type ApiRefillSchedulingHint,
  type ApiRecurringPlan,
  type ApiRecurringPlanReminderVisibility,
} from "@/services/prescriptionsApi";
import type {
  ApiRefillRequest,
  RefillRequestStatus,
  RefillTriggeredBy,
} from "@/services/recurringApi";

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
    throw new PrescriptionsApiError(
      res.status,
      (data.code as string | undefined) ?? "request_failed",
      data.error ?? res.statusText ?? "Request failed.",
    );
  }
  return data as T;
}

export type RefillReviewUrgency = "overdue" | "due_soon" | "routine";

export interface RefillReviewQueueFlags {
  manualReviewRequired: boolean;
  lowConfidence: boolean;
  overdue: boolean;
  dueSoon: boolean;
  duplicateProtectionActive: boolean;
  followUpRequested: boolean;
  persistedManualReview: boolean;
}

export interface RefillReviewQueueItem {
  request: ApiRefillRequest;
  plan: ApiRecurringPlan;
  medicationName: string;
  schedulingHint: ApiRefillSchedulingHint;
  reminderVisibility: ApiRecurringPlanReminderVisibility;
  urgency: RefillReviewUrgency;
  flags: RefillReviewQueueFlags;
}

export interface RefillReviewAdherenceSummary {
  adherenceScore: number | null;
  adherenceRiskLevel: string | null;
  severeRiskTriggered: boolean;
  componentsPresent: string[];
  snapshotAt: string | null;
}

export interface RefillReviewContext {
  request: ApiRefillRequest;
  plan: ApiRecurringPlan;
  prescription: {
    id: string;
    patientId: string;
    animalId: string | null;
    prescriberType: string;
    signedAt: string | null;
    professionalTenantId: string;
  };
  item: {
    id: string;
    medicationName: string;
    medicationCode: string;
    prescribedQuantity: number;
    unit: string;
    structuredDosage: unknown;
    doseAmount: number | null;
    doseUnit: string | null;
    frequencyPerDay: number | null;
    durationDays: number | null;
    route: string | null;
    instructions: string | null;
    boxSize: number | null;
  };
  schedulingHint: ApiRefillSchedulingHint;
  reminderVisibility: ApiRecurringPlanReminderVisibility;
  urgency: RefillReviewUrgency;
  flags: RefillReviewQueueFlags;
  adherence: RefillReviewAdherenceSummary | null;
  planRefillHistory: ApiRefillRequest[];
  clinicalHolds: {
    followUpRequested: boolean;
    manualReviewFlagged: boolean;
    reviewStatus: import("@/services/recurringApi").RefillRequestReviewStatus;
    reviewNote: string | null;
    reviewedAt: string | null;
    reviewedByUserId: string | null;
    followUpRequestedAt: string | null;
    manualReviewRequiredAt: string | null;
  };
}

export interface ListRefillReviewQueueParams {
  status?: RefillRequestStatus;
  urgency?: RefillReviewUrgency;
  manualReviewOnly?: boolean;
  triggeredBy?: RefillTriggeredBy;
  limit?: number;
}

export async function listRefillReviewQueue(
  params: ListRefillReviewQueueParams = {},
): Promise<RefillReviewQueueItem[]> {
  const url = new URL(`${MEDILOOP_API_BASE}/api/refill-requests/review-queue`);
  if (params.status) url.searchParams.set("status", params.status);
  if (params.urgency) url.searchParams.set("urgency", params.urgency);
  if (params.manualReviewOnly) {
    url.searchParams.set("manualReviewOnly", "true");
  }
  if (params.followUpOnly) {
    url.searchParams.set("followUpOnly", "true");
  }
  if (params.pendingReviewOnly) {
    url.searchParams.set("pendingReviewOnly", "true");
  }
  if (params.triggeredBy) {
    url.searchParams.set("triggeredBy", params.triggeredBy);
  }
  if (params.limit != null) {
    url.searchParams.set("limit", String(params.limit));
  }
  const body = await fetchJson<{ items: RefillReviewQueueItem[] }>(
    url.toString(),
    { method: "GET" },
  );
  return body.items;
}

export async function getRefillReviewContext(
  requestId: string,
): Promise<RefillReviewContext> {
  const body = await fetchJson<{ review: RefillReviewContext }>(
    `${MEDILOOP_API_BASE}/api/refill-requests/${
      encodeURIComponent(requestId)
    }/review`,
    { method: "GET" },
  );
  return body.review;
}

export async function requestRefillFollowUp(
  requestId: string,
  note?: string,
): Promise<void> {
  await fetchJson(
    `${MEDILOOP_API_BASE}/api/refill-requests/${
      encodeURIComponent(requestId)
    }/request-follow-up`,
    {
      method: "POST",
      body: JSON.stringify({ note: note ?? null }),
    },
  );
}

export async function flagRefillManualReview(
  requestId: string,
  note?: string,
): Promise<void> {
  await fetchJson(
    `${MEDILOOP_API_BASE}/api/refill-requests/${
      encodeURIComponent(requestId)
    }/flag-manual-review`,
    {
      method: "POST",
      body: JSON.stringify({ note: note ?? null }),
    },
  );
}
