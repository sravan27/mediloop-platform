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
import type { StructuredDosage } from "@/lib/prescriptions/structuredDosage";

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
  prescriptionSecurityLevel?:
    | "internal"
    | "mediloop_secured"
    | "official_national";
  jurisdiction?: "FR" | "LU" | "EU_OTHER";
  officialSubmissionStatus?:
    | "not_applicable"
    | "pending"
    | "submitted"
    | "accepted"
    | "rejected"
    | "unavailable";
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
  patientDisplayName?: string | null;
  prescriberDisplayName?: string | null;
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
  structuredDosage: StructuredDosage | null;
  createdAt: string;
}

export type RecurringPlanCycleType = "days_supply" | "monthly" | "custom";
export type RecurringPlanStatus =
  | "active"
  | "paused"
  | "ended"
  | "cancelled";

export interface ApiRecurringPlanReminderVisibility {
  reminderDueSoon: boolean;
  manualReviewRequired: boolean;
  lastReminderSentAt: string | null;
  nextRefillDueDate: string | null;
  estimatedRunOutDate: string | null;
  schedulingConfidence: string | null;
}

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
  securedRefillMode?: "inherit" | "required" | "off";
  notes: string | null;
  lastReminderSentAt?: string | null;
  lastReminderDueDate?: string | null;
  createdAt: string;
  updatedAt: string;
  reminderVisibility?: ApiRecurringPlanReminderVisibility;
  schedulingHint?: ApiRefillSchedulingHint;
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
    const body = data as {
      error?: string;
      message?: string;
      detail?: string;
      code?: string;
    };
    const code = body.code ?? "request_failed";
    const message =
      body.error ??
      body.message ??
      body.detail ??
      res.statusText ??
      "Request failed.";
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
  return body.items ?? [];
}

/**
 * GET /api/prescriptions/:rxId/items/:itemId/recurring-plan
 *
 * Read-only lookup for the doctor-side prescription detail page.
 * Returns `null` when no active plan exists; throws `404` only when the
 * prescription or item itself cannot be seen by the actor.
 */
export type SchedulingConfidence =
  | "high"
  | "medium"
  | "low"
  | "manual_review";

export interface ApiRefillSchedulingHint {
  nextRefillDueDate: string | null;
  estimatedRunOutDate: string | null;
  confidence: SchedulingConfidence;
  reasonCodes: string[];
  manualReviewRequired: boolean;
  unitsPerDay: number | null;
  daysSupply: number | null;
  reminderBufferDays: number;
  nextCycleEligibleDate: string | null;
}

export interface ActivePlanForItemResponse {
  plan: ApiRecurringPlan | null;
  schedulingHint: ApiRefillSchedulingHint;
}

export async function getActivePlanForItem(
  prescriptionId: string,
  itemId: string,
): Promise<ActivePlanForItemResponse> {
  return fetchJson<ActivePlanForItemResponse>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/items/${encodeURIComponent(itemId)}/recurring-plan`,
    { method: "GET" },
  );
}

export interface RefillSchedulingPreviewBody {
  startDate?: string;
  cycleType?: RecurringPlanCycleType;
  cycleDays?: number | null;
  previousRefillDate?: string | null;
  anchorDate?: string | null;
}

/** POST …/refill-scheduling-preview — read-only hint before plan creation. */
export async function previewRefillScheduling(
  prescriptionId: string,
  itemId: string,
  body: RefillSchedulingPreviewBody,
): Promise<ApiRefillSchedulingHint> {
  const out = await fetchJson<{ schedulingHint: ApiRefillSchedulingHint }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/items/${encodeURIComponent(itemId)}/refill-scheduling-preview`,
    { method: "POST", body: JSON.stringify(body) },
  );
  return out.schedulingHint;
}

/** GET /api/recurring-plans/:planId — prescriber-scoped. */
export async function getRecurringPlan(
  planId: string,
): Promise<ApiRecurringPlan> {
  const body = await fetchJson<{
    plan: ApiRecurringPlan;
    reminderVisibility?: ApiRecurringPlanReminderVisibility;
    schedulingHint?: ApiRefillSchedulingHint;
  }>(
    `${MEDILOOP_API_BASE}/api/recurring-plans/${encodeURIComponent(planId)}`,
    { method: "GET" },
  );
  return {
    ...body.plan,
    reminderVisibility: body.reminderVisibility ?? body.plan.reminderVisibility,
    schedulingHint: body.schedulingHint,
  };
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
  /** Audit trail: how jurisdiction was inferred on the client. */
  jurisdictionSource?: string | null;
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
  structuredDosage?: StructuredDosage | null;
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

export interface UpdatePrescriptionItemBody {
  prescribedQuantity?: number;
  unit?: string;
  instructions?: string | null;
  structuredDosage?: StructuredDosage | null;
  doseAmount?: number | null;
  doseUnit?: string | null;
  frequencyPerDay?: number | null;
  durationDays?: number | null;
  route?: string | null;
}

/** PATCH /api/prescriptions/:rxId/items/:itemId — draft item edit. */
export async function updatePrescriptionItem(
  prescriptionId: string,
  itemId: string,
  body: UpdatePrescriptionItemBody,
): Promise<ApiPrescriptionItem> {
  const out = await fetchJson<{ item: ApiPrescriptionItem }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/items/${encodeURIComponent(itemId)}`,
    { method: "PATCH", body: JSON.stringify(body) },
  );
  return out.item;
}

export type SecuredRefillMode = "inherit" | "required" | "off";

export interface CreateRecurringPlanBody {
  cycleType: RecurringPlanCycleType;
  cycleDays?: number | null;
  totalAllowedRefills: number;
  requiresDoctorApprovalEachTime?: boolean;
  startDate?: string;
  endDate?: string | null;
  notes?: string | null;
  securedRefillMode?: SecuredRefillMode;
}

/** POST /api/prescriptions/:rxId/items/:itemId/recurring-plan */
export async function createRecurringPlan(
  prescriptionId: string,
  itemId: string,
  body: CreateRecurringPlanBody,
): Promise<ApiRecurringPlan> {
  const out = await fetchJson<{ plan: ApiRecurringPlan }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/items/${encodeURIComponent(itemId)}/recurring-plan`,
    { method: "POST", body: JSON.stringify(body) },
  );
  return out.plan;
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

// ---------------------------------------------------------------------------
// Frontend PR 5 — validate / sign / route-to-pharmacy + directory reads
//
// Validate and sign are doctor-only state transitions. Route is
// patient-only by backend design (`patientGuard` on the Oak route).
// The two GET helpers below back the routing card so it can render
// the patient's default pharmacy by name and offer a directory
// picker as override.
// ---------------------------------------------------------------------------

/**
 * POST /api/prescriptions/:id/validate
 *
 * Transitions `draft → clinically_validated`. The body is intentionally
 * empty — the backend accepts (and ignores) a JSON object for
 * forward-compat. Prescriber-only on the server side.
 */
export async function validatePrescription(
  prescriptionId: string,
): Promise<ApiPrescription> {
  const body = await fetchJson<{ prescription: ApiPrescription }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/validate`,
    { method: "POST", body: JSON.stringify({}) },
  );
  return body.prescription;
}

/**
 * POST /api/prescriptions/:id/sign
 *
 * Transitions `clinically_validated → signed`. Same body shape as
 * `validate`. The UI MUST wrap this call in a confirmation modal
 * (see `SignConfirmationModal`) — the backend will happily sign
 * straight through.
 */
export type SigningProvider =
  | "mediloop_dev"
  | "mediloop_internal"
  | "luxtrust_future"
  | "national_future";

export type SigningLevel =
  | "visual_signature"
  | "advanced_signature_future"
  | "qualified_signature_future";

export type DoctorProfessionalIdType =
  | "RPPS"
  | "ADELI"
  | "LU_PROFESSIONAL_ID"
  | "OTHER";

export interface PrescriptionDocumentVerificationMetadata {
  prescriptionReference: string;
  verificationReference: string;
  verificationPath: string;
  qrPayloadVersion: string;
  barcodePayloadVersion: string;
  signingProvider: SigningProvider;
  signingLevel: SigningLevel;
  doctorProfessionalId: string | null;
  doctorProfessionalIdType: DoctorProfessionalIdType | null;
  jurisdictionCountry: "FR" | "LU" | "EU_OTHER";
  signedAt: string;
  signatureAssetKey: string | null;
  signatureAssetVersion: string | null;
  stampAssetKey: string | null;
  barcodesEnabled: boolean;
  prescriptionBarcodePayload: string | null;
  professionalIdBarcodePayload: string | null;
  revocationStatus: "none" | "revoked";
}

export interface PrescriptionDocumentVerificationView {
  metadata: PrescriptionDocumentVerificationMetadata;
  verificationUrl: string;
  qrPayload: string;
}

/** GET /api/prescriptions/:id/document-verification */
export async function getPrescriptionDocumentVerification(
  prescriptionId: string,
): Promise<PrescriptionDocumentVerificationView> {
  return await fetchJson<PrescriptionDocumentVerificationView>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/document-verification`,
    { method: "GET" },
  );
}

export async function signPrescription(
  prescriptionId: string,
): Promise<ApiPrescription> {
  const body = await fetchJson<{ prescription: ApiPrescription }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/sign`,
    { method: "POST", body: JSON.stringify({}) },
  );
  return body.prescription;
}

export interface ApiSecuredArtifact {
  id: string;
  artifactType: string;
  status: "valid" | "revoked" | "superseded" | "expired" | "not_found";
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  supersededByArtifactId: string | null;
  hasSignedPdf: boolean;
}

export interface AuthenticatedSecuredVerifyResponse {
  result: ApiSecuredArtifact["status"];
  prescriptionId: string;
  artifactId: string | null;
  artifactStatus: ApiSecuredArtifact["status"];
  jurisdiction: string | null;
  createdAt: string | null;
  expiresAt: string | null;
  payloadHashPrefix: string | null;
  lineItemCount: number | null;
  prescriptionStatus: string | null;
  officialSubmissionStatus: string | null;
  hasSignedPdfArtifact: boolean;
  signedPdfPlaceholderNote: string;
}

export interface SecurePrescriptionResponse {
  prescriptionId: string;
  securityLevel: string;
  jurisdiction: string;
  officialSubmissionStatus: string;
  payloadHash: string;
  verificationUrl: string;
  verificationToken: string;
  artifacts: ApiSecuredArtifact[];
}

/** POST /api/prescriptions/:id/secure — prescriber only, requires signed status. */
export async function securePrescription(
  prescriptionId: string,
): Promise<SecurePrescriptionResponse> {
  return await fetchJson<SecurePrescriptionResponse>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/secure`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

/** GET /api/prescriptions/:id/secured-artifacts */
export async function listSecuredArtifacts(prescriptionId: string): Promise<{
  artifacts: ApiSecuredArtifact[];
}> {
  return await fetchJson<{ artifacts: ApiSecuredArtifact[] }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/secured-artifacts`,
    { method: "GET" },
  );
}

/** POST /api/prescriptions/:id/secured-verify — authenticated richer verify. */
export async function verifySecuredPrescriptionAuthenticated(
  prescriptionId: string,
): Promise<AuthenticatedSecuredVerifyResponse> {
  return await fetchJson<AuthenticatedSecuredVerifyResponse>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/secured-verify`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

/** POST /api/prescriptions/:id/secured-artifacts/:artifactId/revoke — prescriber only. */
export async function revokeSecuredArtifact(
  prescriptionId: string,
  artifactId: string,
): Promise<{ revokedArtifactIds: string[] }> {
  return await fetchJson<{ revokedArtifactIds: string[] }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/secured-artifacts/${encodeURIComponent(artifactId)}/revoke`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export interface RouteToPharmacyBody {
  /**
   * Optional override. Send `null` (or omit) to use the patient's
   * stored default pharmacy on file. The backend ALWAYS treats this
   * as per-routing — it never mutates `auth.users.preferred_pharmacy_tenant_id`.
   */
  pharmacyTenantId?: string | null;
}

export interface ApiPharmacyInboxItemSlim {
  id: string;
  prescriptionId: string;
  pharmacyTenantId: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export async function getPrescriptionPatientPreferredPharmacy(
  prescriptionId: string,
): Promise<{ pharmacy: { tenantId: string; displayName: string } | null }> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/patient-preferred-pharmacy`,
    { method: "GET" },
  );
}

/**
 * POST /api/prescriptions/:id/route-to-pharmacy
 *
 * Patient or prescriber. Returns the new pharmacy-inbox row.
 */
export async function routeToPharmacy(
  prescriptionId: string,
  body: RouteToPharmacyBody = {},
): Promise<ApiPharmacyInboxItemSlim> {
  const out = await fetchJson<{ inbox: ApiPharmacyInboxItemSlim }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/${
      encodeURIComponent(prescriptionId)
    }/route-to-pharmacy`,
    { method: "POST", body: JSON.stringify(body) },
  );
  return out.inbox;
}

export interface ApiPharmacyDirectoryEntry {
  tenantId: string;
  displayName: string;
}

export interface ListPharmaciesParams {
  search?: string;
  /** 1..50, clamped server-side. Default 20. */
  limit?: number;
}

export interface ListPharmaciesResponse {
  items: ApiPharmacyDirectoryEntry[];
  hasMore: boolean;
}

/** GET /api/pharmacies — thin SELECT-only directory. */
export async function listPharmacies(
  params: ListPharmaciesParams = {},
): Promise<ListPharmaciesResponse> {
  const url = new URL(`${MEDILOOP_API_BASE}/api/pharmacies`);
  if (params.search) url.searchParams.set("search", params.search);
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  return await fetchJson<ListPharmaciesResponse>(url.toString(), {
    method: "GET",
  });
}

/**
 * GET /api/me/preferred-pharmacy
 *
 * Returns `{ pharmacy: ... | null }`. Patient-scoped to self on the
 * server. The UI uses this to render the "Send to my default
 * pharmacy" copy with the actual pharmacy name.
 */
export async function getMyPreferredPharmacy(): Promise<
  ApiPharmacyDirectoryEntry | null
> {
  const body = await fetchJson<{
    pharmacy: ApiPharmacyDirectoryEntry | null;
  }>(
    `${MEDILOOP_API_BASE}/api/me/preferred-pharmacy`,
    { method: "GET" },
  );
  return body.pharmacy;
}

/** PUT /api/me/preferred-pharmacy — sets auth.users.preferred_pharmacy_tenant_id. */
export async function putMyPreferredPharmacy(
  pharmacyTenantId: string | null,
): Promise<ApiPharmacyDirectoryEntry | null> {
  const body = await fetchJson<{
    ok?: boolean;
    pharmacy: ApiPharmacyDirectoryEntry | null;
    error?: string;
  }>(`${MEDILOOP_API_BASE}/api/me/preferred-pharmacy`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pharmacyTenantId }),
  });
  return body.pharmacy ?? null;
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
