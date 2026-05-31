import type { PrescriptionDoctorAttestationRow } from "../types/prescriptionTrust.types.ts";
import type { PrescriptionTrustProviderId } from "./types/prescriptionTrustProvider.types.ts";

export type QualifiedPrescriptionTrustSignature = {
  status: "signed";
  sessionId: string;
  verificationId: string;
  signedAt: string;
  provider: PrescriptionTrustProviderId;
  sandbox: boolean;
  profile?: Record<string, unknown> | null;
  externalReference?: string | null;
};

export function isQualifiedPrescriptionTrustSignature(
  value: unknown,
): value is QualifiedPrescriptionTrustSignature {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return record.status === "signed" &&
    typeof record.sessionId === "string" &&
    typeof record.verificationId === "string";
}

export function hasQualifiedProviderSignature(
  attestation: PrescriptionDoctorAttestationRow,
): boolean {
  const meta = attestation.attestationMetadata;
  if (!meta || typeof meta !== "object") return false;
  return isQualifiedPrescriptionTrustSignature(meta.providerSignature);
}

/** @deprecated Use hasQualifiedProviderSignature */
export const hasMockProviderSignature = hasQualifiedProviderSignature;
