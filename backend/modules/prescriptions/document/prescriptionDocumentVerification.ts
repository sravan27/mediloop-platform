/**
 * Prescription document verification codes — QR + barcode payload builders.
 * Encodes references only; never medication or patient clinical data.
 */

import type { CountryCode, Prescription } from "../types/index.ts";
import type {
  DoctorProfessionalIdType,
  JurisdictionCountry,
  PrescriptionDocumentVerificationMetadata,
  SigningLevel,
  SigningProvider,
} from "../types/documentVerification.ts";
import {
  BARCODE_PAYLOAD_VERSION,
  QR_PAYLOAD_VERSION,
} from "../types/documentVerification.ts";

export const DOCUMENT_VERIFY_PATH_PREFIX =
  "/api/prescriptions/document-verify/";

export function prescriptionBarcodesEnabled(
  env: { get: (key: string) => string | undefined } = Deno.env,
): boolean {
  const raw = env.get("MEDILOOP_PRESCRIPTION_BARCODES_ENABLED");
  if (raw == null || raw.trim() === "") return true;
  return raw === "1" || raw.toLowerCase() === "true";
}

export function buildPrescriptionReference(prescriptionId: string): string {
  return `RX-${prescriptionId.slice(0, 8).toUpperCase()}`;
}

/** Opaque reference derived from immutable snapshot hash (no PHI). */
export function buildVerificationReference(snapshotHash: string): string {
  return snapshotHash.slice(0, 32);
}

export function buildVerificationPath(verificationReference: string): string {
  return `${DOCUMENT_VERIFY_PATH_PREFIX}${verificationReference}`;
}

export function buildVerificationUrl(
  apiBaseUrl: string,
  verificationReference: string,
): string {
  const base = apiBaseUrl.replace(/\/$/, "");
  return `${base}${buildVerificationPath(verificationReference)}`;
}

export function resolveJurisdictionCountry(
  countryCode: CountryCode,
): JurisdictionCountry {
  if (countryCode === "FR") return "FR";
  if (countryCode === "LU") return "LU";
  return "EU_OTHER";
}

export function resolveProfessionalIdType(
  jurisdiction: JurisdictionCountry,
): DoctorProfessionalIdType {
  if (jurisdiction === "FR") return "RPPS";
  if (jurisdiction === "LU") return "LU_PROFESSIONAL_ID";
  return "OTHER";
}

export function resolveSigningProvider(): SigningProvider {
  if (Deno.env.get("MEDILOOP_DEV_PRESCRIPTION_SIGNER") === "1") {
    return "mediloop_dev";
  }
  return "mediloop_internal";
}

export function resolveSigningLevel(): SigningLevel {
  return "visual_signature";
}

export interface PrescriberSigningAssets {
  licenseNumber: string | null;
  doctorLogoR2Key: string | null;
  doctorSignatureR2Key: string | null;
  profileUpdatedAt: string | null;
}

export interface BuildDocumentVerificationInput {
  prescription: Prescription;
  signedAt: string;
  snapshotHash: string;
  prescriberAssets: PrescriberSigningAssets;
}

export function buildDocumentVerificationMetadata(
  input: BuildDocumentVerificationInput,
  env: { get: (key: string) => string | undefined } = Deno.env,
): PrescriptionDocumentVerificationMetadata {
  const jurisdictionCountry = resolveJurisdictionCountry(input.prescription.countryCode);
  const prescriptionReference = buildPrescriptionReference(input.prescription.id);
  const verificationReference = buildVerificationReference(input.snapshotHash);
  const barcodesEnabled = prescriptionBarcodesEnabled(env);
  const professionalId = input.prescriberAssets.licenseNumber?.trim() || null;

  const prescriptionBarcodePayload = barcodesEnabled
    ? prescriptionReference
    : null;
  const professionalIdBarcodePayload = barcodesEnabled && professionalId
    ? professionalId
    : null;

  return {
    prescriptionReference,
    verificationReference,
    verificationPath: buildVerificationPath(verificationReference),
    qrPayloadVersion: QR_PAYLOAD_VERSION,
    barcodePayloadVersion: BARCODE_PAYLOAD_VERSION,
    signingProvider: resolveSigningProvider(),
    signingLevel: resolveSigningLevel(),
    doctorProfessionalId: professionalId,
    doctorProfessionalIdType: professionalId
      ? resolveProfessionalIdType(jurisdictionCountry)
      : null,
    jurisdictionCountry,
    signedAt: input.signedAt,
    signatureAssetKey: input.prescriberAssets.doctorSignatureR2Key,
    signatureAssetVersion: input.prescriberAssets.profileUpdatedAt,
    stampAssetKey: input.prescriberAssets.doctorLogoR2Key,
    barcodesEnabled,
    prescriptionBarcodePayload,
    professionalIdBarcodePayload,
    revocationStatus: "none",
  };
}

/** QR encodes verification URL only — safe to print/scan. */
export function buildQrPayload(
  apiBaseUrl: string,
  metadata: Pick<
    PrescriptionDocumentVerificationMetadata,
    "verificationReference"
  >,
): string {
  return buildVerificationUrl(apiBaseUrl, metadata.verificationReference);
}

export function assertSafeBarcodePayload(payload: string): void {
  const lower = payload.toLowerCase();
  const forbidden = ["medication", "patient", "diagnosis", "dosage"];
  for (const word of forbidden) {
    if (lower.includes(word)) {
      throw new Error(`Barcode payload must not contain sensitive token: ${word}`);
    }
  }
  if (payload.length > 80) {
    throw new Error("Barcode payload too long");
  }
}

export function assertSafeQrPayload(payload: string): void {
  if (!payload.startsWith("http://") && !payload.startsWith("https://")) {
    throw new Error("QR payload must be an https verification URL");
  }
  const lower = payload.toLowerCase();
  if (
    lower.includes("medication") ||
    lower.includes("patientid=") ||
    lower.includes("diagnosis")
  ) {
    throw new Error("QR payload must not embed clinical data");
  }
}
