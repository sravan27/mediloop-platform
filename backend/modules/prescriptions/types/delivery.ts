import type {
  DeliveryFailureReason,
  DeliveryRecipientType,
  DeliveryStatus,
  PackageStatus,
  TemperatureRequirement,
} from "./statuses.ts";

// ---------------------------------------------------------------------------
// Packages
// ---------------------------------------------------------------------------

export interface Package {
  id: string;
  orderId: string;
  pharmacyTenantId: string;
  packageReference: string;
  status: PackageStatus;
  packedByUserId: string | null;
  sealedAt: string | null;
  tamperEvidentSealCode: string | null;
  temperatureRequirement: TemperatureRequirement;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Deliveries
// ---------------------------------------------------------------------------

/**
 * Server-side delivery record. The raw verification token is NEVER part of
 * this shape — only the hash + expiry are persisted/returned. The plaintext
 * token only ever lives in two places:
 *   - encoded inside the QR PNG handed to the patient
 *   - the one-shot return value of `DeliveryService.createDelivery()`
 *     (Phase 4) immediately before that PNG is generated.
 */
export interface Delivery {
  id: string;
  orderId: string;
  packageId: string;
  deliveryProviderId: string | null;
  assignedCourierUserId: string | null;
  assignedByUserId: string | null;
  assignedAt: string | null;
  assignmentConfirmedAt: string | null;
  serviceLevel: string | null;
  promisedBy: string | null;
  slaAcceptedAt: string | null;
  slaStatus: string | null;
  status: DeliveryStatus;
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
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export type DeliveryScanOutcome =
  | "valid"
  | "invalid"
  | "expired"
  | "already_used"
  | "rate_limited";

export interface DeliveryQrScanAttempt {
  id: string;
  deliveryId: string | null;
  scannedTokenHash: string;
  outcome: DeliveryScanOutcome;
  deliveryProviderId: string | null;
  driverExternalId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  geoLat: number | null;
  geoLng: number | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Input shapes (Phase 4 services will use these)
// ---------------------------------------------------------------------------

export interface CreatePackageInput {
  orderId: string;
  pharmacyTenantId: string;
  packageReference?: string; // generated if omitted
  temperatureRequirement?: TemperatureRequirement;
  metadata?: Record<string, unknown>;
}

export interface SealPackageInput {
  packageId: string;
  packedByUserId: string;
  tamperEvidentSealCode: string;
  temperatureRequirement?: TemperatureRequirement;
}

export interface VerifyDeliveryQrInput {
  /** Plaintext token decoded from the QR. */
  token: string;
  deliveryProviderId?: string | null;
  driverExternalId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  geoLat?: number | null;
  geoLng?: number | null;
}
