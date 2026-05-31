import { emailService } from "../../../../shared/services/emailService.ts";
import type {
  PrescriptionTrustInitiateInput,
  PrescriptionTrustInitiateResult,
  PrescriptionTrustProvider,
  PrescriptionTrustValidationEnrichment,
} from "../types/prescriptionTrustProvider.types.ts";
import { hasMockProviderSignature } from "../prescriptionTrustAttestationOrchestrator.ts";

export const emailLinkPrescriptionTrustProvider: PrescriptionTrustProvider = {
  id: "email_link",
  label: "Secure email link",
  requiresExternalSigning: false,

  async initiateAttestation(
    input: PrescriptionTrustInitiateInput,
  ): Promise<PrescriptionTrustInitiateResult> {
    await emailService.sendPrescriptionDoctorAttestationEmail({
      email: input.attestation.doctorEmail,
      patientName: input.patientName,
      token: input.token,
      expiresAt: input.expiresAt,
    });
    return {};
  },

  enrichValidation(): PrescriptionTrustValidationEnrichment {
    return {
      providerId: "email_link",
      requiresExternalSigning: false,
      providerLabel: "Secure email link",
    };
  },

  async assertCanAttest(): Promise<void> {
    // No extra step for basic email-link attestation.
  },
};

async function simulateLuxTrustSignature(): Promise<Record<string, unknown>> {
  const sessionId = crypto.randomUUID();
  return {
    status: "signed",
    sessionId,
    verificationId: `VER-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    signedAt: new Date().toISOString(),
    provider: "mock",
  };
}

export const mockPrescriptionTrustProvider: PrescriptionTrustProvider = {
  id: "mock",
  label: "Mock qualified signature (dev)",
  requiresExternalSigning: true,

  async initiateAttestation(
    input: PrescriptionTrustInitiateInput,
  ): Promise<PrescriptionTrustInitiateResult> {
    const externalSessionId = crypto.randomUUID();
    await emailService.sendPrescriptionDoctorAttestationEmail({
      email: input.attestation.doctorEmail,
      patientName: input.patientName,
      token: input.token,
      expiresAt: input.expiresAt,
    });
    return {
      externalSessionId,
      metadata: { mockFlow: true },
    };
  },

  enrichValidation(): PrescriptionTrustValidationEnrichment {
    return {
      providerId: "mock",
      requiresExternalSigning: true,
      signingEndpoint: "/api/prescriptions/trust/providers/mock/sign",
      providerLabel: "Mock qualified signature (dev)",
    };
  },

  async assertCanAttest({ attestation }): Promise<void> {
    if (hasMockProviderSignature(attestation)) return;
    throw new Error(
      "Complete the mock qualified signature step before attesting",
    );
  },

  async handleCallback(payload) {
    const token = String(payload.token ?? "").trim();
    if (!token) return null;
    const outcome = String(payload.outcome ?? "attested");
    return {
      token,
      outcome: outcome === "declined" ? "declined" : "attested",
      metadata: { callback: true, ...(await simulateLuxTrustSignature()) },
    };
  },
};

export const luxtrustPrescriptionTrustProvider: PrescriptionTrustProvider = {
  id: "luxtrust",
  label: "LuxTrust qualified signature",
  requiresExternalSigning: true,

  async initiateAttestation(input) {
    const externalSessionId = crypto.randomUUID();
    await emailService.sendPrescriptionDoctorAttestationEmail({
      email: input.attestation.doctorEmail,
      patientName: input.patientName,
      token: input.token,
      expiresAt: input.expiresAt,
    });
    return {
      externalSessionId,
      externalReference: `luxtrust-pending-${externalSessionId}`,
      metadata: { luxtrustFlow: true, status: "pending_signature" },
    };
  },

  enrichValidation(): PrescriptionTrustValidationEnrichment {
    return {
      providerId: "luxtrust",
      requiresExternalSigning: true,
      signingEndpoint: "/api/prescriptions/trust/providers/luxtrust/sign",
      providerLabel: "LuxTrust qualified signature",
    };
  },

  async assertCanAttest({ attestation }): Promise<void> {
    if (hasMockProviderSignature(attestation)) return;
    throw new Error(
      "LuxTrust qualified signature is required before attesting",
    );
  },

  async handleCallback(payload) {
    const token = String(payload.token ?? payload.externalReference ?? "").trim();
    if (!token) return null;
    return {
      token,
      outcome: payload.outcome === "declined" ? "declined" : "attested",
      metadata: {
        luxtrustCallback: true,
        ...(await simulateLuxTrustSignature()),
      },
    };
  },
};

export const docapostePrescriptionTrustProvider: PrescriptionTrustProvider = {
  id: "docaposte",
  label: "Docaposte / Universign",
  requiresExternalSigning: true,

  async initiateAttestation() {
    throw new Error(
      "Docaposte trust provider is not configured yet. Set PRESCRIPTION_TRUST_PROVIDER=email_link or mock.",
    );
  },

  enrichValidation(): PrescriptionTrustValidationEnrichment {
    return {
      providerId: "docaposte",
      requiresExternalSigning: true,
      providerLabel: "Docaposte / Universign",
    };
  },

  async assertCanAttest(): Promise<void> {
    throw new Error("Docaposte trust provider is not configured yet");
  },
};

export async function applyMockProviderSignature(
  attestationId: string,
  providerId: "mock" | "luxtrust",
): Promise<Record<string, unknown>> {
  const signature = await simulateLuxTrustSignature();
  signature.provider = providerId;
  const { prescriptionDoctorAttestationRepository } = await import(
    "../../repositories/prescriptionDoctorAttestationRepository.ts"
  );
  await prescriptionDoctorAttestationRepository.updateAttestationMetadata(
    attestationId,
    { providerSignature: signature },
  );
  return signature;
}
