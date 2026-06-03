/**
 * Frontend PR 2 — typed read-only client for the pharmacy side of the
 * prescription workflow.
 *
 * Covers:
 *   - GET /api/pharmacy/prescriptions              — inbox list
 *   - GET /api/pharmacy/prescriptions/:id          — inbox row detail
 *   - GET /api/pharmacy/prescriptions/:inboxId/preparation
 *                                                  — availability snapshot
 *
 * Wraps the same `buildAuthHeaders` + `MEDILOOP_API_BASE` pattern as
 * `prescriptionsApi.ts` (PR 1) and reuses the same error class so the
 * shared `ErrorPanel` knows how to render either domain's failures.
 *
 * Wire types are camelCase mirrors of the corresponding backend types
 * (`PharmacyInboxItem`, `PreparationSummary`, …). Keep this file in
 * lock-step with `backend/modules/prescriptions/types/pharmacy.ts`.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import type { ApiPrescriptionItem } from "@/services/prescriptionsApi";

// ---------------------------------------------------------------------------
// Wire types
// ---------------------------------------------------------------------------

export type PharmacyInboxStatus =
  | "received"
  | "accepted"
  | "rejected"
  | "preparing"
  | "ready"
  | "dispensed"
  | "cancelled";

export interface ApiPharmacyInboxItem {
  id: string;
  prescriptionId: string;
  pharmacyTenantId: string;
  sentByUserId: string;
  routedByMembershipId: string | null;
  patientId: string | null;
  status: PharmacyInboxStatus;
  createdAt: string;
  viewedAt: string | null;
  acceptedAt: string | null;
  acceptedByMembershipId: string | null;
  rejectedAt: string | null;
  rejectedByMembershipId: string | null;
  rejectionReason: string | null;
  preparationStartedAt: string | null;
  preparationStartedByMembershipId: string | null;
  /** Set when inbox row originates from an approved refill (migration_083). */
  refillRequestId: string | null;
  updatedAt: string;
  /** Enriched on list endpoint when a patient upload is linked. */
  uploadTrustSummary?: ApiPharmacyInboxUploadTrustSummary | null;
  /** Patient full name when available (list endpoint). */
  patientDisplayName?: string | null;
}

export interface ApiPharmacyInboxUploadTrustSummary {
  trustStatus: string;
  doctorAttestationStatus: "attested" | "declined" | "pending" | null;
}

/**
 * Wire-format availability tag. Mirrors `PreparationAvailabilityTag`
 * on the backend (`backend/modules/prescriptions/types/pharmacy.ts`).
 * The display layer (`AvailabilityBadge`) maps these onto the
 * product-spec vocabulary the user asked us to render
 * (`in_stock`, `insufficient_stock`, `under_order`, `unavailable`,
 * `discontinued`, `generic_available`).
 */
export type PreparationAvailabilityTag =
  | "in_stock"
  | "low_stock"
  | "partially_available"
  | "out_of_stock"
  | "under_order"
  | "discontinued_or_unavailable"
  | "generic_available";

export type PreparationPrimaryTag =
  | "in_stock"
  | "low_stock"
  | "partially_available"
  | "out_of_stock"
  | "under_order"
  | "discontinued_or_unavailable";

export interface ApiPreparationExactStock {
  stockItemId: string;
  quantityAvailable: number;
  reorderThreshold: number;
  expiryDate: string | null;
  unitCost: number | null;
  salePrice: number | null;
  reimbursementRate: number | null;
}

export interface ApiPreparationGenericAlternative {
  stockItemId: string;
  medicationCode: string;
  medicationCodeSystem: string;
  medicationName: string;
  activeSubstance: string | null;
  quantityAvailable: number;
  unitCost: number | null;
  salePrice: number | null;
  reimbursementRate: number | null;
}

export type PreparationStockMatchSource =
  | "medication_catalog"
  | "manual_stock"
  | "unavailable";

export interface ApiPreparationItemAvailability {
  prescriptionItemId: string;
  medicationCode: string;
  medicationCodeSystem: string;
  medicationName: string;
  prescribedQuantity: number;
  dosageSummary: string;
  primaryTag: PreparationPrimaryTag;
  tags: PreparationAvailabilityTag[];
  hasGenericAlternative: boolean;
  hasPendingSupplierOrder: boolean;
  stockMatchSource: PreparationStockMatchSource;
  batchExpired: boolean;
  exactStock: ApiPreparationExactStock | null;
  genericAlternatives: ApiPreparationGenericAlternative[];
  expectedRestockDate: string | null;
}

export interface ApiPreparationSummary {
  inbox: ApiPharmacyInboxItem;
  prescription: {
    id: string;
    patientId: string;
    professionalTenantId: string;
    countryCode: string;
    prescriberType: string;
    prescriptionType: string;
    signedAt: string | null;
    status: string;
    prescriptionSecurityLevel?: string;
  };
  preparationStartedAt: string;
  preparationStartedByMembershipId: string | null;
  items: ApiPreparationItemAvailability[];
  overallStatus: "ready_to_assemble" | "needs_attention";
  securedRefill?: {
    refillRequestId: string;
    securedArtifactId: string | null;
    artifactLifecycleStatus:
      | "valid"
      | "revoked"
      | "superseded"
      | "expired"
      | "unavailable";
  } | null;
  uploadedDocumentTrust?: ApiUploadedDocumentTrust | null;
}

export interface ApiUploadedDocumentTrust {
  documentId: string;
  linkSource: "prescription" | "patient_latest";
  trustStatus: string;
  ocrStatus: string;
  mimeType: string;
  uploadedAt: string;
  originalFileUrl: string;
  pharmacyReviewed: boolean;
  doctorAttestation: {
    status: string;
    attestedAt: string | null;
    declinedAt: string | null;
  } | null;
  ocrExtract: {
    doctorName: string | null;
  } | null;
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
// Endpoints
// ---------------------------------------------------------------------------

export interface ListInboxParams {
  /** 1 - 100; backend default is 25. */
  limit?: number;
  status?: PharmacyInboxStatus;
}

export interface ListInboxResponse {
  items: ApiPharmacyInboxItem[];
}

/**
 * GET /api/pharmacy/prescriptions — pharmacy-tenant-scoped inbox list.
 * Limit + status are server-side filters; missing values fall back
 * to the service defaults.
 */
export async function listPharmacyInbox(
  params: ListInboxParams = {},
): Promise<ListInboxResponse> {
  const url = new URL(`${MEDILOOP_API_BASE}/api/pharmacy/prescriptions`);
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  if (params.status) url.searchParams.set("status", params.status);
  return await fetchJson<ListInboxResponse>(url.toString(), { method: "GET" });
}

/**
 * GET /api/pharmacy/prescriptions/:id — one inbox row.
 * Backend returns `{ inbox, prescription, items, … }` — for PR 2 we
 * only consume the `inbox` part on the list page; the preparation
 * page goes through `getPreparationSnapshot` instead.
 */
export interface ApiInboxPrescriptionSummary {
  id: string;
  patientId: string;
  status: string;
  signedAt: string | null;
  clinicalContext: string | null;
  patientDisplayName?: string | null;
  prescriberDisplayName?: string | null;
  prescriberProfessionalTitle?: string | null;
  prescriptionSecurityLevel?: string | null;
}

export interface InboxDetailResponse {
  inbox: ApiPharmacyInboxItem;
  prescription?: ApiInboxPrescriptionSummary;
  items?: ApiPrescriptionItem[];
}

export async function getPharmacyInboxRow(
  inboxId: string,
): Promise<InboxDetailResponse> {
  return await fetchJson<InboxDetailResponse>(
    `${MEDILOOP_API_BASE}/api/pharmacy/prescriptions/${
      encodeURIComponent(inboxId)
    }`,
    { method: "GET" },
  );
}

/**
 * GET /api/pharmacy/prescriptions/:inboxId/preparation
 *
 * Returns the full preparation snapshot — inbox row, compact
 * prescription header, per-line availability tags, and any
 * generic alternatives. Read-only: PR 2 deliberately does NOT
 * call `POST start-preparation`, so an inbox that hasn't been
 * transitioned out of `accepted` will surface the backend's
 * `inbox_not_in_preparation` error and the page renders a friendly
 * empty state.
 */
export async function getPreparationSnapshot(
  inboxId: string,
): Promise<ApiPreparationSummary> {
  return await fetchJson<ApiPreparationSummary>(
    `${MEDILOOP_API_BASE}/api/pharmacy/prescriptions/${
      encodeURIComponent(inboxId)
    }/preparation`,
    { method: "GET" },
  );
}

export async function getUploadedDocumentTrust(
  inboxId: string,
): Promise<ApiUploadedDocumentTrust | null> {
  const body = await fetchJson<{ trust: ApiUploadedDocumentTrust | null }>(
    `${MEDILOOP_API_BASE}/api/pharmacy/prescriptions/${
      encodeURIComponent(inboxId)
    }/uploaded-document-trust`,
    { method: "GET" },
  );
  return body.trust ?? null;
}

export async function acknowledgeUploadedDocumentTrust(
  inboxId: string,
): Promise<ApiUploadedDocumentTrust> {
  const body = await fetchJson<{ trust: ApiUploadedDocumentTrust }>(
    `${MEDILOOP_API_BASE}/api/pharmacy/prescriptions/${
      encodeURIComponent(inboxId)
    }/uploaded-document-trust/acknowledge`,
    { method: "POST" },
  );
  return body.trust;
}

// ---------------------------------------------------------------------------
// Frontend PR 6 — pharmacy operational write actions
// ---------------------------------------------------------------------------
//
// Wire types + clients for accept / reject / start-preparation /
// assemble-order / get-order / lock-for-payment. The patient-facing
// renew + checkout-URL flow lives in a separate patient flow (out
// of scope for PR 6); the pharmacist UI only sees that a payment
// session was created and its status.
// ---------------------------------------------------------------------------

/**
 * Fulfilment kind mirror of `backend/.../types/pharmacy.ts:FulfilmentKind`.
 * The UI surfaces these per line during assembly.
 */
export type FulfilmentKind =
  | "exact"
  | "generic"
  | "unavailable"
  | "deferred";

/** Recorded patient intent on a basket line. Mirror of backend. */
export type PatientChoice =
  | "accepted_generic"
  | "refused_generic"
  | "wants_later_delivery"
  | "transfer_remaining_to_other_pharmacy";

/** Per-line wire shape for `POST assemble-order`. Snake-case fields
 *  are intentionally avoided — the backend repo enforces camelCase
 *  in/out for prescription resources. */
export interface AssembleOrderInputLine {
  prescriptionItemId: string;
  fulfilmentKind: FulfilmentKind;
  /** Defaults to 0 for unavailable/deferred; required > 0 for exact/generic. */
  quantity?: number;
  /** Required when fulfilmentKind === "generic" — the chosen pharmacy
   *  stock item to dispense. */
  stockItemId?: string | null;
  dispensedMedicationCode?: string | null;
  dispensedMedicationName?: string | null;
  unitPrice?: number | null;
  reimbursementRate?: number | null;
  unavailableReason?: string | null;
  patientChoice?: PatientChoice | null;
}

export interface AssembleOrderInput {
  /** Full snapshot — partial submissions surface as
   *  400 `missing_prescription_items`. */
  items: AssembleOrderInputLine[];
}

/** Order-side status mirror — narrower than the FE `PharmacyOrderStatus`
 *  in ordersApi.ts, intentionally accepting any string so we don't break
 *  if the backend adds a new status before we sync types. */
export interface ApiPharmacyOrder {
  id: string;
  pharmacyTenantId: string;
  patientId: string;
  prescriptionId: string;
  inboxId: string;
  status: string;
  patientDueAmount: number | null;
  currencyCode: string | null;
  partialOrderReason: string | null;
  createdAt: string;
  updatedAt: string;
  assembledAt: string | null;
  lockedForPaymentAt: string | null;
  paidAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
}

export type PharmacyOrderItemStatus =
  | "selected"
  | "unavailable"
  | "ordered_from_supplier"
  | "substituted"
  | "deferred"
  | "cancelled"
  | "dispensed";

export interface ApiPharmacyOrderItem {
  id: string;
  orderId: string;
  prescriptionItemId: string;
  stockItemId: string | null;
  /** Present when the API sends it; otherwise derive from `status`. */
  fulfilmentKind?: FulfilmentKind;
  isGenericSubstitution: boolean;
  status: PharmacyOrderItemStatus;
  quantity: number;
  dispensedMedicationCode: string;
  dispensedMedicationName: string;
  unitPrice: number | null;
  reimbursementRate: number | null;
  unavailableReason: string | null;
  patientChoice: PatientChoice | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiAssembledOrderSummary {
  order: ApiPharmacyOrder;
  items: ApiPharmacyOrderItem[];
  /** Roll-up counts surfaced for the UI status strip. */
  kindCounts: Record<FulfilmentKind, number>;
  patientChoiceCounts: Record<PatientChoice, number>;
}

/** Slim view of the payment session returned by lock-for-payment.
 *  We intentionally do NOT surface `checkoutUrl` to the pharmacist
 *  in the UI — the patient receives the link via their own flow.
 *  Keeping it on the wire type is fine: the response carries it,
 *  but the pharmacist page never renders it. */
export type ApiPaymentProvider = "stripe" | "mollie" | "adyen" | "other";
export type ApiPaymentProviderRecordStatus =
  | "pending"
  | "open"
  | "completed"
  | "expired"
  | "cancelled"
  | "failed"
  | "refunded";

export interface ApiPaymentSessionSummary {
  orderId: string;
  paymentRecordId: string;
  provider: ApiPaymentProvider;
  status: ApiPaymentProviderRecordStatus;
  amount: number;
  currencyCode: string;
  /** Patient checkout URL — NEVER render this to the pharmacist UI. */
  checkoutUrl: string;
  expiresAt: string | null;
  createdAt: string;
}

// ---- Endpoints ----

/** POST /api/pharmacy/prescriptions/:id/accept — received → accepted. */
export async function acceptPharmacyInbox(
  inboxId: string,
): Promise<ApiPharmacyInboxItem> {
  const body = await fetchJson<{ inbox: ApiPharmacyInboxItem }>(
    `${MEDILOOP_API_BASE}/api/pharmacy/prescriptions/${
      encodeURIComponent(inboxId)
    }/accept`,
    { method: "POST", body: JSON.stringify({}) },
  );
  return body.inbox;
}

/** POST /api/pharmacy/prescriptions/:id/reject — received → rejected. */
export async function rejectPharmacyInbox(
  inboxId: string,
  reason: string | null,
): Promise<ApiPharmacyInboxItem> {
  const body = await fetchJson<{ inbox: ApiPharmacyInboxItem }>(
    `${MEDILOOP_API_BASE}/api/pharmacy/prescriptions/${
      encodeURIComponent(inboxId)
    }/reject`,
    { method: "POST", body: JSON.stringify({ reason }) },
  );
  return body.inbox;
}

/** POST /api/pharmacy/prescriptions/:inboxId/start-preparation —
 *  accepted → preparing. Returns the fresh preparation summary so
 *  the page can re-render without a second GET. */
export async function startPharmacyPreparation(
  inboxId: string,
): Promise<ApiPreparationSummary> {
  return await fetchJson<ApiPreparationSummary>(
    `${MEDILOOP_API_BASE}/api/pharmacy/prescriptions/${
      encodeURIComponent(inboxId)
    }/start-preparation`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

/** POST /api/pharmacy/prescriptions/:inboxId/assemble-order */
export async function assemblePharmacyOrder(
  inboxId: string,
  input: AssembleOrderInput,
): Promise<ApiAssembledOrderSummary> {
  return await fetchJson<ApiAssembledOrderSummary>(
    `${MEDILOOP_API_BASE}/api/pharmacy/prescriptions/${
      encodeURIComponent(inboxId)
    }/assemble-order`,
    { method: "POST", body: JSON.stringify(input) },
  );
}

/** GET /api/pharmacy/prescriptions/:inboxId/order */
export async function getPharmacyAssembledOrder(
  inboxId: string,
): Promise<ApiAssembledOrderSummary | null> {
  try {
    return await fetchJson<ApiAssembledOrderSummary>(
      `${MEDILOOP_API_BASE}/api/pharmacy/prescriptions/${
        encodeURIComponent(inboxId)
      }/order`,
      { method: "GET" },
    );
  } catch (err) {
    if (
      err instanceof PrescriptionsApiError && err.code === "order_not_found"
    ) {
      return null;
    }
    throw err;
  }
}

/**
 * POST /api/pharmacy/prescriptions/:inboxId/lock-for-payment
 *
 * Locks the assembled basket and creates the first patient-facing
 * payment session. The pharmacist UI must ONLY surface the session
 * status — never the checkout URL — and must never present a
 * "Mark as paid" CTA. The Stripe webhook is the single source of
 * truth for payment state.
 */
export async function lockOrderForPayment(
  inboxId: string,
): Promise<ApiPaymentSessionSummary> {
  return await fetchJson<ApiPaymentSessionSummary>(
    `${MEDILOOP_API_BASE}/api/pharmacy/prescriptions/${
      encodeURIComponent(inboxId)
    }/lock-for-payment`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

// ---------------------------------------------------------------------------
// PR1 — pharmacy shortage notifications
// ---------------------------------------------------------------------------

export type PharmacyShortageReason =
  | "out_of_stock"
  | "partial_stock"
  | "under_order"
  | "discontinued"
  | "unavailable"
  | "generic_available";

export type PatientShortageChoice =
  | "wait_for_restock"
  | "accept_generic"
  | "request_other_pharmacy"
  | "cancel_item";

export interface ApiPharmacyShortageNotification {
  id: string;
  pharmacyTenantId: string;
  prescriptionId: string;
  pharmacyOrderId: string | null;
  prescriptionItemId: string;
  patientUserId: string;
  status: "draft" | "sent" | "acknowledged" | "cancelled";
  reason: PharmacyShortageReason;
  pharmacistMessage: string | null;
  expectedRestockDate: string | null;
  patientChoiceRequested: boolean;
  patientChoice: PatientShortageChoice | null;
  sentAt: string | null;
  acknowledgedAt: string | null;
  createdAt: string;
}

export async function createPharmacyShortageNotification(
  inboxId: string,
  body: {
    prescriptionItemId: string;
    reason: PharmacyShortageReason;
    pharmacistMessage?: string;
    expectedRestockDate?: string;
    patientChoiceRequested?: boolean;
    pharmacyOrderId?: string;
  },
): Promise<ApiPharmacyShortageNotification> {
  const res = await fetchJson<{ notification: ApiPharmacyShortageNotification }>(
    `${MEDILOOP_API_BASE}/api/pharmacy/prescriptions/${
      encodeURIComponent(inboxId)
    }/shortage-notifications`,
    { method: "POST", body: JSON.stringify(body) },
  );
  return res.notification;
}

export async function listPharmacyShortageNotifications(
  inboxId: string,
): Promise<ApiPharmacyShortageNotification[]> {
  const res = await fetchJson<{ items: ApiPharmacyShortageNotification[] }>(
    `${MEDILOOP_API_BASE}/api/pharmacy/prescriptions/${
      encodeURIComponent(inboxId)
    }/shortage-notifications`,
  );
  return res.items;
}

export type TransferRequestStatus =
  | "sent_to_target_pharmacy"
  | "accepted_by_target_pharmacy"
  | "rejected_by_target_pharmacy";

export interface ApiPharmacyTransferRequest {
  id: string;
  shortageNotificationId: string;
  prescriptionId: string;
  sourcePharmacyTenantId: string;
  targetPharmacyTenantId: string;
  patientUserId: string;
  targetInboxId: string | null;
  status: TransferRequestStatus | string;
  matchType: string | null;
  distanceKm: number | null;
  sentToTargetAt?: string | null;
  remainingItemCount?: number;
}

export interface ApiTargetTransferItemView {
  prescriptionItemId: string;
  medicationName: string;
  medicationCode: string;
  medicationCodeSystem: string;
  requestedQuantity: number | null;
  reason: string | null;
  estimatedAvailability: string | null;
}

export interface ApiTargetTransferRequestDetail {
  transferRequest: ApiPharmacyTransferRequest;
  patientDisplayName: string | null;
  transferredItems: ApiTargetTransferItemView[];
}

export async function listPharmacyTransferRequests(): Promise<
  ApiPharmacyTransferRequest[]
> {
  const res = await fetchJson<{ items: ApiPharmacyTransferRequest[] }>(
    `${MEDILOOP_API_BASE}/api/pharmacy/transfer-requests`,
  );
  return res.items;
}

export async function getPharmacyTransferRequest(
  transferRequestId: string,
): Promise<ApiTargetTransferRequestDetail> {
  return await fetchJson<ApiTargetTransferRequestDetail>(
    `${MEDILOOP_API_BASE}/api/pharmacy/transfer-requests/${
      encodeURIComponent(transferRequestId)
    }`,
  );
}

export async function acceptPharmacyTransferRequest(
  transferRequestId: string,
): Promise<ApiPharmacyTransferRequest> {
  const res = await fetchJson<{ transferRequest: ApiPharmacyTransferRequest }>(
    `${MEDILOOP_API_BASE}/api/pharmacy/transfer-requests/${
      encodeURIComponent(transferRequestId)
    }/accept`,
    { method: "POST", body: JSON.stringify({}) },
  );
  return res.transferRequest;
}

export async function rejectPharmacyTransferRequest(
  transferRequestId: string,
  reason?: string,
): Promise<ApiPharmacyTransferRequest> {
  const res = await fetchJson<{ transferRequest: ApiPharmacyTransferRequest }>(
    `${MEDILOOP_API_BASE}/api/pharmacy/transfer-requests/${
      encodeURIComponent(transferRequestId)
    }/reject`,
    { method: "POST", body: JSON.stringify({ reason }) },
  );
  return res.transferRequest;
}
