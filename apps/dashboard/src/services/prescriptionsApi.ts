/**
 * Frontend PR 1 — typed read-only client for the prescriptions module.
 *
 * Why this file exists
 * ----------------------------------------------------------------------
 * The legacy `clinicalApi.ts` client targets an older, flat prescription
 * row shape (`medication_name`, `dosage`, `frequency`, `duration`).
 * The current backend (Phase 2 / Phase 3) returns:
 *
 *   GET  /api/prescriptions           → { items, nextCursor }
 *   GET  /api/prescriptions/:id       → { prescription }
 *   GET  /api/prescriptions/:id/items → { items }
 *   GET  /api/recurring-plans/:id     → { plan }
 *   GET  /api/refill-requests/:id     → { request }
 *   GET  /api/prescriptions/:rxId/items/:itemId/recurring-plan
 *                                     → { plan: RecurringPrescriptionPlan | null }
 *
 * This module provides a *single source of truth* for those wire shapes
 * and a thin, typed `fetch` wrapper for each route. It is intentionally
 * read-only — no write helpers (create / sign / route-to-pharmacy /
 * pause-plan / approve-refill) live here, and there is no caching layer.
 * Callers wrap it with TanStack Query when they need cache + loading
 * semantics.
 *
 * Auth + tenant context come from `lib/activeContext` exactly like the
 * other clients (`notificationsApi`, `professionalWorkspaceApi`).
 *
 * Mirroring the backend types
 * ----------------------------------------------------------------------
 * The interfaces below are camelCase mirrors of:
 *   - backend/modules/prescriptions/types/prescription.ts
 *   - backend/modules/prescriptions/types/recurring.ts
 * Drift between the two sides is caught by:
 *   - the FE unit tests in this file's sibling `prescriptionsApi.test.ts`
 *   - the BE service-layer tests that own the wire-shape contracts.
 * Keep the field names in lock-step.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";

// ---------------------------------------------------------------------------
// Wire types (backend shape, camelCase)
// ---------------------------------------------------------------------------

export type PrescriptionStatus =
  | "draft"
  | "clinically_validated"
  | "signed"
  | "active"
  | "completed"
  | "cancelled"
  | "expired"
  | "superseded";

export type PrescriptionType = "normal" | "secure" | "narcotic";
export type PrescriberType = "doctor" | "veterinarian";
export type PrescriptionRecurrenceType = "one_off" | "recurring";
export type SecurePrescriptionControlStatus =
  | "not_secure"
  | "pending_check"
  | "approved"
  | "blocked";
export type OfficialSystemStatus =
  | "not_submitted"
  | "submitted"
  | "accepted"
  | "rejected";

export interface ApiPrescription {
  id: string;
  countryCode: string;
  patientId: string;
  animalId: string | null;
  prescriberUserId: string;
  professionalTenantId: string;
  createdByMembershipId: string | null;
  prescriberType: PrescriberType;
  prescriptionType: PrescriptionType;
  recurrenceType: PrescriptionRecurrenceType;
  status: PrescriptionStatus;
  secureControlStatus: SecurePrescriptionControlStatus;
  officialSystemStatus: OfficialSystemStatus;
  clinicalContext: string | null;
  officialPrescriptionId: string | null;
  officialPrescriptionQrPayloadRef: string | null;
  signedDocumentFileId: string | null;
  expiresAt: string | null;
  signedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiPrescriptionItem {
  id: string;
  prescriptionId: string;
  medicationCode: string | null;
  medicationCodeSystem: string | null;
  medicationName: string;
  activeSubstance: string | null;
  dosageForm: string | null;
  strength: string | null;
  prescribedQuantity: number;
  unit: string | null;
  boxSize: number | null;
  doseAmount: number | null;
  doseUnit: string | null;
  frequencyPerDay: number | null;
  durationDays: number | null;
  route: string | null;
  substitutionAllowed: boolean;
  genericGroupCode: string | null;
  isControlledOrSecured: boolean;
  instructions: string | null;
  createdAt: string;
}

export type RecurringPlanCycleType = "days_supply" | "monthly" | "custom";
export type RecurringPlanStatus =
  | "active"
  | "paused"
  | "ended"
  | "cancelled";

export interface ApiRecurringPlan {
  id: string;
  prescriptionId: string;
  prescriptionItemId: string;
  patientId: string;
  cycleType: RecurringPlanCycleType;
  cycleDays: number | null;
  totalAllowedRefills: number;
  refillsUsed: number;
  startDate: string;
  endDate: string | null;
  nextEligibleRefillDate: string | null;
  status: RecurringPlanStatus;
  requiresDoctorApprovalEachTime: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type RefillRequestStatus =
  | "pending_doctor_approval"
  | "approved"
  | "rejected"
  | "sent_to_pharmacy"
  | "fulfilled"
  | "cancelled";

export interface ApiRefillRequest {
  id: string;
  recurringPlanId: string;
  prescriptionItemId: string;
  patientId: string;
  triggeredBy: "patient" | "system" | "pharmacist";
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
// Errors
// ---------------------------------------------------------------------------

/**
 * Domain-level error surfaced by the prescription API. Keeps the
 * machine-readable backend `code` (e.g. `prescription_not_found`) and
 * HTTP status so UIs can render specific empty / forbidden states.
 */
export class PrescriptionsApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "PrescriptionsApiError";
  }
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

async function parseJson<T>(res: Response): Promise<T> {
  return (await res.json().catch(() => ({}))) as T;
}

async function fetchJson<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const res = await fetch(input, {
    ...init,
    headers: buildAuthHeaders(
      // Body-less GETs don't need a Content-Type — the backend
      // (Oak BodyType resolver) is fine either way, but omitting it
      // keeps preflights simpler in CORS dev mode.
      init?.method && init.method !== "GET"
        ? { "Content-Type": "application/json", ...(init?.headers as Record<string, string>) }
        : (init?.headers as Record<string, string>),
    ),
  });
  const data = await parseJson<T & { error?: string; code?: string }>(res);
  if (!res.ok) {
    const code = (data.code as string | undefined) ?? "request_failed";
    const message = data.error ?? res.statusText ?? "Request failed.";
    throw new PrescriptionsApiError(res.status, code, message);
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

export interface ListPrescriptionsParams {
  /** 1 - 100; backend default is 25. */
  limit?: number;
  cursor?: string | null;
  status?: PrescriptionStatus;
  createdAfter?: string;
  createdBefore?: string;
}

export interface ListPrescriptionsResponse {
  items: ApiPrescription[];
  nextCursor: string | null;
}

/** GET /api/prescriptions — actor-scoped list with cursor pagination. */
export async function listPrescriptions(
  params: ListPrescriptionsParams = {},
): Promise<ListPrescriptionsResponse> {
  const url = new URL(`${MEDILOOP_API_BASE}/api/prescriptions`);
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  if (params.cursor) url.searchParams.set("cursor", params.cursor);
  if (params.status) url.searchParams.set("status", params.status);
  if (params.createdAfter) {
    url.searchParams.set("createdAfter", params.createdAfter);
  }
  if (params.createdBefore) {
    url.searchParams.set("createdBefore", params.createdBefore);
  }
  return await fetchJson<ListPrescriptionsResponse>(url.toString(), {
    method: "GET",
  });
}

/** GET /api/prescriptions/:id → 404 surfaces as `prescription_not_found`. */
export async function getPrescription(id: string): Promise<ApiPrescription> {
  const body = await fetchJson<{ prescription: ApiPrescription }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${encodeURIComponent(id)}`,
    { method: "GET" },
  );
  return body.prescription;
}

/** GET /api/prescriptions/:id/items — visibility piggy-backs on getById. */
export async function listPrescriptionItems(
  prescriptionId: string,
): Promise<ApiPrescriptionItem[]> {
  const body = await fetchJson<{ items: ApiPrescriptionItem[] }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/items`,
    { method: "GET" },
  );
  return body.items;
}

/**
 * GET /api/prescriptions/:rxId/items/:itemId/recurring-plan
 *
 * Read-only lookup for the doctor-side prescription detail page.
 * Returns `null` when no active plan exists; throws `404` only when the
 * prescription or item itself cannot be seen by the actor.
 */
export async function getActivePlanForItem(
  prescriptionId: string,
  itemId: string,
): Promise<ApiRecurringPlan | null> {
  const body = await fetchJson<{ plan: ApiRecurringPlan | null }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/items/${encodeURIComponent(itemId)}/recurring-plan`,
    { method: "GET" },
  );
  return body.plan;
}

/** GET /api/recurring-plans/:planId — prescriber-scoped. */
export async function getRecurringPlan(
  planId: string,
): Promise<ApiRecurringPlan> {
  const body = await fetchJson<{ plan: ApiRecurringPlan }>(
    `${MEDILOOP_API_BASE}/api/recurring-plans/${encodeURIComponent(planId)}`,
    { method: "GET" },
  );
  return body.plan;
}

// ---------------------------------------------------------------------------
// Frontend PR 4 — doctor-side write actions on draft prescriptions
//
// Surface:
//   POST  /api/prescriptions               — create draft
//   POST  /api/prescriptions/:id/items     — add a medication item to a draft
//   PATCH /api/prescriptions/:id           — patch editable fields of a draft
//                                            (also used to cancel via
//                                            `cancellationReason`)
//
// Every write returns the same `PrescriptionsApiError` shape on
// non-2xx so the UI can map the backend's stable `code` to a
// human-friendly sentence via `prescriptionErrorMessages.ts`.
// ---------------------------------------------------------------------------

export interface CreatePrescriptionDraftBody {
  countryCode: string;
  patientId: string;
  /** Required for veterinarians, forbidden for human prescribers. */
  animalId?: string | null;
  prescriptionType: PrescriptionType;
  recurrenceType: PrescriptionRecurrenceType;
  clinicalContext?: string | null;
}

/** POST /api/prescriptions — creates a new draft for the active actor. */
export async function createPrescriptionDraft(
  body: CreatePrescriptionDraftBody,
): Promise<ApiPrescription> {
  const out = await fetchJson<{ prescription: ApiPrescription }>(
    `${MEDILOOP_API_BASE}/api/prescriptions`,
    { method: "POST", body: JSON.stringify(body) },
  );
  return out.prescription;
}

export interface AddPrescriptionItemBody {
  medicationCode: string;
  medicationCodeSystem: string;
  medicationName: string;
  activeSubstance?: string | null;
  dosageForm?: string | null;
  strength?: string | null;
  prescribedQuantity: number;
  unit: string;
  boxSize?: number | null;
  doseAmount?: number | null;
  doseUnit?: string | null;
  frequencyPerDay?: number | null;
  durationDays?: number | null;
  route?: string | null;
  substitutionAllowed?: boolean;
  genericGroupCode?: string | null;
  isControlledOrSecured?: boolean;
  instructions?: string | null;
}

/** POST /api/prescriptions/:id/items — adds one medication line. */
export async function addPrescriptionItem(
  prescriptionId: string,
  body: AddPrescriptionItemBody,
): Promise<ApiPrescriptionItem> {
  const out = await fetchJson<{ item: ApiPrescriptionItem }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/items`,
    { method: "POST", body: JSON.stringify(body) },
  );
  return out.item;
}

export interface UpdatePrescriptionDraftPatch {
  prescriptionType?: PrescriptionType;
  recurrenceType?: PrescriptionRecurrenceType;
  expiresAt?: string | null;
  clinicalContext?: string | null;
  /**
   * Setting `cancellationReason` to a non-empty string transitions the
   * draft to `cancelled`. The backend stamps `cancelled_at` server-side
   * — UIs MUST NOT send a status here.
   */
  cancellationReason?: string | null;
}

/** PATCH /api/prescriptions/:id — edits editable fields of a draft. */
export async function updatePrescriptionDraft(
  prescriptionId: string,
  patch: UpdatePrescriptionDraftPatch,
): Promise<ApiPrescription> {
  const out = await fetchJson<{ prescription: ApiPrescription }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }`,
    { method: "PATCH", body: JSON.stringify(patch) },
  );
  return out.prescription;
}

/**
 * Convenience: PATCH with `cancellationReason` set. Kept distinct from
 * `updatePrescriptionDraft` so callers (and tests) can intent-match the
 * "discard this draft" action without re-deriving the payload shape.
 */
export async function cancelPrescriptionDraft(
  prescriptionId: string,
  reason: string,
): Promise<ApiPrescription> {
  return updatePrescriptionDraft(prescriptionId, {
    cancellationReason: reason,
  });
}

/** GET /api/refill-requests/:requestId. */
export async function getRefillRequest(
  requestId: string,
): Promise<ApiRefillRequest> {
  const body = await fetchJson<{ request: ApiRefillRequest }>(
    `${MEDILOOP_API_BASE}/api/refill-requests/${
      encodeURIComponent(requestId)
    }`,
    { method: "GET" },
  );
  return body.request;
}
