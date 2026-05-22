/**
 * Phase 2 PR 8 — Packaging + Delivery QR additive types.
 *
 * The base aggregate shapes (`Package`, `Delivery`,
 * `DeliveryQrScanAttempt`, `*Status`, `*Reason`) already live in
 * `./delivery.ts` and `./statuses.ts`. This file only adds the
 * new PR 8 pieces:
 *
 *   - DeliveryProvider / DeliveryProviderApiKey storage shapes
 *     (back the new x-delivery-provider-key auth header)
 *   - Request / response DTOs for the pharmacist and driver
 *     endpoints introduced in this PR.
 */

import type {
  Delivery,
  DeliveryQrScanAttempt as _DeliveryQrScanAttempt,
  Package,
} from "./delivery.ts";
import type { PharmacyCourierHandoverStatus } from "./deliveryGovernance.ts";
import type {
  DeliveryFailureReason,
  DeliveryRecipientType,
  DeliveryStatus,
  TemperatureRequirement,
} from "./statuses.ts";

// ---------------------------------------------------------------------------
// Delivery provider storage shapes
// ---------------------------------------------------------------------------

export type DeliveryProviderStatus = "active" | "suspended" | "archived";

export type DeliveryProviderApiKeyStatus = "active" | "revoked";

export interface DeliveryProvider {
  id: string;
  name: string;
  status: DeliveryProviderStatus;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryProviderApiKey {
  id: string;
  deliveryProviderId: string;
  name: string;
  apiKeyHash: string;
  status: DeliveryProviderApiKeyStatus;
  revokedAt: string | null;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** What we want callers to receive after a successful API key check. */
export interface ResolvedDeliveryProvider {
  providerId: string;
  apiKeyId: string;
}

// ---------------------------------------------------------------------------
// Request bodies
// ---------------------------------------------------------------------------

/** `POST /api/pharmacy/orders/:orderId/packages` — optional inputs. */
export interface CreatePackageBody {
  temperatureRequirement?: TemperatureRequirement;
  recipientType?: DeliveryRecipientType;
  recipientName?: string | null;
  metadata?: Record<string, unknown>;
}

/** `POST /api/pharmacy/packages/:packageId/seal` — optional inputs. */
export interface SealPackageBody {
  tamperEvidentSealCode?: string | null;
  /**
   * Per-package override of the default token TTL. Capped at 30
   * days at the service layer. Omit to use `DELIVERY_TOKEN_TTL_DAYS`.
   */
  tokenTtlDays?: number;
}

export type DeliveryScanIntent = "pickup" | "deliver" | "fail";

/** `POST /api/delivery/scan` — driver-facing body. */
export interface DeliveryScanBody {
  token: string;
  intent: DeliveryScanIntent;
  recipientType?: DeliveryRecipientType;
  recipientName?: string | null;
  failureReason?: DeliveryFailureReason | null;
  driverExternalId?: string | null;
  geoLat?: number | null;
  geoLng?: number | null;
}

// ---------------------------------------------------------------------------
// Response shapes
// ---------------------------------------------------------------------------

/**
 * Output of `POST /seal`. The `rawToken` is the ONLY moment we
 * ever surface the cleartext token — the pharmacist UI must
 * render it into the QR PNG and discard. After this response,
 * server-side state never holds the raw token again.
 *
 * `qrPayload` is the literal string the QR code should encode.
 * For PR 8 it equals `rawToken`; we keep it as its own field so
 * that future PRs can move to a structured payload
 * (e.g. `mediloop://delivery?t=...`) without breaking clients.
 */
export interface SealPackageResult {
  package: Package;
  delivery: Delivery;
  rawToken: string;
  qrPayload: string;
  tokenExpiresAt: string;
}

/**
 * Output of `POST /api/delivery/scan`. DELIBERATELY minimal per
 * the locked-in PR 8 design choice: no order / prescription /
 * medication info; no patient address; no patient name. Drivers
 * must use their own dispatch system for routing details.
 */
export interface DeliveryScanSuccessResponse {
  packageReference: string;
  deliveryStatus: DeliveryStatus;
  recipientType: DeliveryRecipientType;
  recipientName: string | null;
  transitionedAt: string;
}

/** Output of `GET /api/pharmacy/packages/:packageId`. */
export interface PharmacyPackageView {
  package: Package;
  /** `null` until the package has been sealed. */
  delivery: Delivery | null;
  /** Logistics-only courier handover gate for pharmacy staff. */
  courierHandover: PharmacyCourierHandoverStatus | null;
}
