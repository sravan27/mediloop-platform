/**
 * Frontend PR 2 — typed read-only client for order + package timelines.
 *
 * Covers:
 *   - GET /api/orders/:orderId/status            — slim status view
 *   - GET /api/pharmacy/packages/:packageId      — package + delivery
 *
 * Wire types are camelCase mirrors of `PharmacyPackageView`,
 * `Package`, and `Delivery` on the backend (see
 * `backend/modules/prescriptions/types/delivery.ts` and
 * `backend/modules/prescriptions/types/packaging.ts`).
 *
 * NOTE on the package view
 * ----------------------------------------------------------------------
 * The package + delivery shapes intentionally do NOT contain any
 * medication names, prescription details, diagnoses, or patient
 * addresses. The driver-facing scan endpoint follows the same rule.
 * The frontend renders only a whitelisted subset on top of this —
 * see `pages/pharmacy/PackageTimelinePage.tsx`.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

// ---------------------------------------------------------------------------
// Wire types — orders
// ---------------------------------------------------------------------------

export type PharmacyOrderStatus =
  | "draft"
  | "awaiting_patient_confirmation"
  | "awaiting_payment"
  | "paid"
  | "preparing"
  | "packaged"
  | "ready_for_pickup"
  | "out_for_delivery"
  | "delivered"
  | "partially_delivered"
  | "cancelled";

/**
 * Slim status timeline view returned by `GET /api/orders/:orderId/status`.
 * Mirrors `OrderStatusView` on the backend. No item, amount, or
 * currency fields — those have dedicated endpoints.
 */
export interface ApiOrderStatus {
  id: string;
  pharmacyTenantId: string;
  patientId: string;
  status: PharmacyOrderStatus;
  partialOrderReason: string | null;
  createdAt: string;
  updatedAt: string;
  assembledAt: string | null;
  lockedForPaymentAt: string | null;
  paidAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  deliveryId: string | null;
}

// ---------------------------------------------------------------------------
// Wire types — packages / deliveries
// ---------------------------------------------------------------------------

export type PackageStatus =
  | "created"
  | "items_verified"
  | "sealed"
  | "picked_up"
  | "delivered"
  | "returned";

export type DeliveryStatus =
  | "pending_assignment"
  | "assigned"
  | "picked_up"
  | "in_transit"
  | "delivered"
  | "failed"
  | "returned_to_pharmacy";

export type DeliveryFailureReason =
  | "recipient_absent"
  | "recipient_refused"
  | "wrong_address"
  | "damaged"
  | "expired_token"
  | "other";

export type TemperatureRequirement = "ambient" | "cool" | "cold" | "frozen";
export type DeliveryRecipientType = "patient" | "trusted_person";

export interface ApiPackage {
  id: string;
  orderId: string;
  pharmacyTenantId: string;
  packageReference: string;
  status: PackageStatus;
  packedByUserId: string | null;
  sealedAt: string | null;
  tamperEvidentSealCode: string | null;
  temperatureRequirement: TemperatureRequirement;
  /** Free-form pharmacy-side metadata. NOT rendered by the UI. */
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ApiDelivery {
  id: string;
  orderId: string;
  packageId: string;
  deliveryProviderId: string | null;
  status: DeliveryStatus;
  /** Hash-only — the raw token only ever lives in the QR PNG. */
  deliveryVerificationTokenHash: string;
  tokenExpiresAt: string;
  deliveryQrFileId: string | null;
  recipientType: DeliveryRecipientType;
  recipientName: string | null;
  recipientVerifiedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  failedAt: string | null;
  failureReason: DeliveryFailureReason | null;
  /** Free-form provider-side metadata. NOT rendered by the UI. */
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ApiPharmacyCourierHandover {
  canHandOverToCourier: boolean;
  warningMessage: string | null;
  courierDisplayName: string | null;
  assignmentConfirmed: boolean;
  courierAuthenticated: boolean;
  slaStatus: string | null;
}

export interface ApiPharmacyPackageView {
  package: ApiPackage;
  delivery: ApiDelivery | null;
  courierHandover?: ApiPharmacyCourierHandover | null;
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

/** GET /api/orders/:orderId/status — pharmacy + patient + superadmin. */
export async function getOrderStatus(orderId: string): Promise<ApiOrderStatus> {
  const body = await fetchJson<{ order: ApiOrderStatus }>(
    `${MEDILOOP_API_BASE}/api/orders/${encodeURIComponent(orderId)}/status`,
    { method: "GET" },
  );
  return body.order;
}

/**
 * GET /api/pharmacy/packages/:packageId — pharmacy-scoped.
 * Returns `{ package, delivery }`. Delivery is `null` for packages
 * that haven't been sealed yet.
 */
export async function getPharmacyPackage(
  packageId: string,
): Promise<ApiPharmacyPackageView> {
  return await fetchJson<ApiPharmacyPackageView>(
    `${MEDILOOP_API_BASE}/api/pharmacy/packages/${
      encodeURIComponent(packageId)
    }`,
    { method: "GET" },
  );
}
