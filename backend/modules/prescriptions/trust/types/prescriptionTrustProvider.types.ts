import type { PrescriptionDoctorAttestationRow } from "../../types/prescriptionTrust.types.ts";

/** Configured trust providers for patient-uploaded prescription attestation. */
export type PrescriptionTrustProviderId =
  | "email_link"
  | "mock"
  | "luxtrust"
  | "docaposte"
  | "manual";

export type PrescriptionTrustInitiateInput = {
  attestation: PrescriptionDoctorAttestationRow;
  patientName: string;
  documentCreatedAt: string;
  token: string;
  expiresAt: Date;
};

export type PrescriptionTrustInitiateResult = {
  externalSessionId?: string | null;
  externalReference?: string | null;
  metadata?: Record<string, unknown> | null;
};

export type PrescriptionTrustValidationEnrichment = {
  providerId: PrescriptionTrustProviderId;
  requiresExternalSigning: boolean;
  signingEndpoint?: string | null;
  /** sandbox_post = POST signingEndpoint; oauth_redirect = browser redirect to signingUrl */
  signingMode?: "sandbox_post" | "oauth_redirect";
  signingUrl?: string | null;
  signatureCompleted?: boolean;
  providerLabel: string;
};

export type PrescriptionTrustProvider = {
  readonly id: PrescriptionTrustProviderId;
  readonly label: string;
  /** Whether doctor must complete an external qualified signature step first. */
  readonly requiresExternalSigning: boolean;

  initiateAttestation(
    input: PrescriptionTrustInitiateInput,
  ): Promise<PrescriptionTrustInitiateResult>;

  enrichValidation(
    attestation: PrescriptionDoctorAttestationRow,
  ): PrescriptionTrustValidationEnrichment;

  /** Provider-specific gate before recording attestation. */
  assertCanAttest(input: {
    attestation: PrescriptionDoctorAttestationRow;
    requestMetadata?: Record<string, unknown> | null;
  }): Promise<void>;

  /**
   * Optional async callback/webhook handler. Return outcome to finalize attestation.
   */
  handleCallback?(
    payload: Record<string, unknown>,
  ): Promise<{
    token: string;
    outcome: "attested" | "declined";
    metadata?: Record<string, unknown> | null;
  } | null>;
};

export function parsePrescriptionTrustProviderId(
  value: string | null | undefined,
): PrescriptionTrustProviderId {
  const normalized = (value ?? "").trim().toLowerCase();
  switch (normalized) {
    case "mock":
      return "mock";
    case "luxtrust":
    case "luxtrust_future":
      return "luxtrust";
    case "docaposte":
    case "docaposte_future":
    case "universign":
    case "signaturit":
      return "docaposte";
    case "manual":
      return "manual";
    case "email_link":
    default:
      return "email_link";
  }
}

export function getConfiguredPrescriptionTrustProviderId(): PrescriptionTrustProviderId {
  return parsePrescriptionTrustProviderId(
    Deno.env.get("PRESCRIPTION_TRUST_PROVIDER"),
  );
}
