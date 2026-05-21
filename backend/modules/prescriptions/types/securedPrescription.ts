import type {
  CountryCode,
  Jurisdiction,
  OfficialSubmissionStatus,
  PrescriptionSecurityLevel,
  SecuredArtifactType,
} from "./statuses.ts";
import type { MedicationCodeSystem } from "./statuses.ts";
import type { StructuredDosage } from "../dosage/structuredDosage.ts";

/** Canonical secured payload (schema v1). */
export interface SecuredCanonicalItem {
  id: string;
  medicationCode: string;
  medicationCodeSystem: MedicationCodeSystem;
  medicationName: string;
  prescribedQuantity: number;
  unit: string;
  doseAmount: number | null;
  doseUnit: string | null;
  frequencyPerDay: number | null;
  durationDays: number | null;
  route: string | null;
  instructions: string | null;
  structuredDosage: StructuredDosage | null;
}

export interface SecuredCanonicalPayload {
  schemaVersion: 1;
  prescriptionId: string;
  patientId: string;
  prescriberUserId: string;
  professionalTenantId: string;
  jurisdiction: Jurisdiction;
  issuedAt: string;
  expiresAt: string | null;
  recurrenceType: string;
  securityLevel: PrescriptionSecurityLevel;
  previousArtifactHash: string | null;
  items: SecuredCanonicalItem[];
}

export interface SecuredPrescriptionArtifact {
  id: string;
  prescriptionId: string;
  artifactType: SecuredArtifactType;
  payloadHash: string;
  signatureAlgorithm: string | null;
  signedByUserId: string;
  signedByMembershipId: string;
  professionalTenantId: string;
  jurisdiction: Jurisdiction;
  expiresAt: string | null;
  createdAt: string;
  revokedAt: string | null;
  metadata: Record<string, unknown>;
}

export interface SignatureManifest {
  schemaVersion: 1;
  payloadHash: string;
  signatureAlgorithm: string;
  signatureValue: string;
  signedAt: string;
  signerKind: "local_dev" | "kms" | "hsm";
}

export type PublicVerificationResult =
  | "valid"
  | "revoked"
  | "superseded"
  | "expired"
  | "not_found";

export interface PublicVerificationResponse {
  result: PublicVerificationResult;
  prescriptionStatus: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
  prescriberOrganizationName: string | null;
}

/** Authenticated verification (pharmacy / prescriber) — richer, still no PHI. */
export interface AuthenticatedVerificationResponse {
  result: PublicVerificationResult;
  prescriptionId: string;
  artifactId: string | null;
  artifactStatus: PublicVerificationResult;
  jurisdiction: Jurisdiction | null;
  createdAt: string | null;
  expiresAt: string | null;
  payloadHashPrefix: string | null;
  lineItemCount: number | null;
  prescriptionStatus: string | null;
  officialSubmissionStatus: OfficialSubmissionStatus | null;
  hasSignedPdfArtifact: boolean;
  /** Future: signed_pdf + FHIR DocumentReference — not generated in PR 2. */
  signedPdfPlaceholderNote: string;
}

export interface SecuredArtifactSummary {
  id: string;
  artifactType: SecuredArtifactType;
  status: PublicVerificationResult;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  supersededByArtifactId: string | null;
  hasSignedPdf: boolean;
}

export interface SecurePrescriptionResult {
  prescriptionId: string;
  securityLevel: PrescriptionSecurityLevel;
  jurisdiction: Jurisdiction;
  officialSubmissionStatus: OfficialSubmissionStatus;
  payloadHash: string;
  verificationUrl: string;
  /** Opaque token — only returned to authorized callers once at creation. */
  verificationToken: string;
  artifacts: SecuredPrescriptionArtifact[];
}

/** Map legacy country_code to jurisdiction. */
export function jurisdictionFromCountryCode(
  countryCode: CountryCode,
): Jurisdiction {
  if (countryCode === "FR") return "FR";
  if (countryCode === "LU") return "LU";
  return "EU_OTHER";
}
