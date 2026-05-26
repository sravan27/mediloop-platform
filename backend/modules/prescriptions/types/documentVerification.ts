/**
 * Document verification metadata for signed prescriptions (Phase 1–3 prep).
 * Stored inside immutable signed snapshot JSONB — no separate migration required.
 */

export const QR_PAYLOAD_VERSION = "1" as const;
export const BARCODE_PAYLOAD_VERSION = "1" as const;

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

export type JurisdictionCountry = "FR" | "LU" | "EU_OTHER";

/** Frozen at signing time — URLs are derived at read/render from reference + env base. */
export interface PrescriptionDocumentVerificationMetadata {
  prescriptionReference: string;
  verificationReference: string;
  /** API path only (no host) — e.g. /api/prescriptions/document-verify/{ref} */
  verificationPath: string;
  qrPayloadVersion: typeof QR_PAYLOAD_VERSION;
  barcodePayloadVersion: typeof BARCODE_PAYLOAD_VERSION;
  signingProvider: SigningProvider;
  signingLevel: SigningLevel;
  doctorProfessionalId: string | null;
  doctorProfessionalIdType: DoctorProfessionalIdType | null;
  jurisdictionCountry: JurisdictionCountry;
  signedAt: string;
  signatureAssetKey: string | null;
  signatureAssetVersion: string | null;
  stampAssetKey: string | null;
  barcodesEnabled: boolean;
  prescriptionBarcodePayload: string | null;
  professionalIdBarcodePayload: string | null;
  revocationStatus: "none" | "revoked";
}

/** Public-safe verify response — no medication/patient clinical details. */
export interface PublicDocumentVerificationResult {
  valid: boolean;
  verificationReference: string;
  prescriptionReference: string;
  signedAt: string | null;
  jurisdictionCountry: JurisdictionCountry | null;
  signingProvider: SigningProvider | null;
  signingLevel: SigningLevel | null;
  prescriptionStatus: string | null;
  snapshotHash: string | null;
  securedVerificationAvailable: boolean;
}
