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
  updatedAt: string;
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

export interface ApiPreparationItemAvailability {
  prescriptionItemId: string;
  medicationCode: string;
  medicationCodeSystem: string;
  medicationName: string;
  prescribedQuantity: number;
  primaryTag: PreparationPrimaryTag;
  tags: PreparationAvailabilityTag[];
  hasGenericAlternative: boolean;
  hasPendingSupplierOrder: boolean;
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
  };
  preparationStartedAt: string;
  preparationStartedByMembershipId: string | null;
  items: ApiPreparationItemAvailability[];
  overallStatus: "ready_to_assemble" | "needs_attention";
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
export interface InboxDetailResponse {
  inbox: ApiPharmacyInboxItem;
  /** Additional fields the backend ships with the inbox detail — left
   *  as unknown to keep this client agnostic to future enrichments. */
  prescription?: unknown;
  items?: unknown;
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
