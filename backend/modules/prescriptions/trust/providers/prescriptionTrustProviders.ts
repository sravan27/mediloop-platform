import { emailService } from "../../../../shared/services/emailService.ts";
import { isLuxTrustPrescriptionOAuthReady } from "../../../auth/services/luxtrustOAuthConfig.ts";
import { isDocapostePrescriptionSignaturitReady } from "../../../auth/services/docaposteSignaturitConfig.ts";
import { completeDocapostePrescriptionSignature } from "../adapters/docapostePrescriptionTrustAdapter.ts";
import { completeLuxTrustPrescriptionSignature } from "../adapters/luxtrustPrescriptionTrustAdapter.ts";
import {
  hasQualifiedProviderSignature,
  type QualifiedPrescriptionTrustSignature,
} from "../qualifiedPrescriptionTrustSignature.ts";
import type {
  PrescriptionTrustInitiateInput,
  PrescriptionTrustInitiateResult,
  PrescriptionTrustProvider,
  PrescriptionTrustValidationEnrichment,
} from "../types/prescriptionTrustProvider.types.ts";
import type { PrescriptionDoctorAttestationRow } from "../../types/prescriptionTrust.types.ts";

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

async function simulateDevSignature(
  providerId: "mock",
): Promise<QualifiedPrescriptionTrustSignature> {
  const sessionId = crypto.randomUUID();
  return {
    status: "signed",
    sessionId,
    verificationId: `VER-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    signedAt: new Date().toISOString(),
    provider: providerId,
    sandbox: true,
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
    if (hasQualifiedProviderSignature(attestation)) return;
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
      metadata: { callback: true, providerSignature: await simulateDevSignature("mock") },
    };
  },
};

export const luxtrustPrescriptionTrustProvider: PrescriptionTrustProvider = {
  id: "luxtrust",
  label: "LuxTrust qualified signature",
  requiresExternalSigning: true,

  async initiateAttestation(input) {
    const externalSessionId = crypto.randomUUID();
    const productionOAuth = isLuxTrustPrescriptionOAuthReady();
    await emailService.sendPrescriptionDoctorAttestationEmail({
      email: input.attestation.doctorEmail,
      patientName: input.patientName,
      token: input.token,
      expiresAt: input.expiresAt,
    });
    return {
      externalSessionId,
      externalReference: `luxtrust-pending-${externalSessionId}`,
      metadata: {
        luxtrustFlow: true,
        status: "pending_signature",
        sandbox: !productionOAuth,
        oauth: productionOAuth,
      },
    };
  },

  enrichValidation(
    attestation: PrescriptionDoctorAttestationRow,
  ): PrescriptionTrustValidationEnrichment {
    const signatureCompleted = hasQualifiedProviderSignature(attestation);
    const productionOAuth = isLuxTrustPrescriptionOAuthReady();
    if (productionOAuth) {
      return {
        providerId: "luxtrust",
        requiresExternalSigning: true,
        signingMode: "oauth_redirect",
        signingUrl:
          `/api/oauth/luxtrust/prescription-attestation?token=${encodeURIComponent(attestation.token)}`,
        signatureCompleted,
        providerLabel: "LuxTrust qualified signature",
      };
    }
    return {
      providerId: "luxtrust",
      requiresExternalSigning: true,
      signingMode: "sandbox_post",
      signingEndpoint: "/api/prescriptions/trust/providers/luxtrust/sign",
      signatureCompleted,
      providerLabel: "LuxTrust qualified signature",
    };
  },

  async assertCanAttest({ attestation }): Promise<void> {
    if (hasQualifiedProviderSignature(attestation)) return;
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
        providerSignature: {
          status: "signed",
          sessionId: String(payload.sessionId ?? crypto.randomUUID()),
          verificationId: String(payload.verificationId ?? "callback"),
          signedAt: new Date().toISOString(),
          provider: "luxtrust",
          sandbox: true,
        },
      },
    };
  },
};

export const docapostePrescriptionTrustProvider: PrescriptionTrustProvider = {
  id: "docaposte",
  label: "Docaposte / Signaturit (ex-Universign)",
  requiresExternalSigning: true,

  async initiateAttestation(input) {
    const externalSessionId = crypto.randomUUID();
    const productionSignaturit = isDocapostePrescriptionSignaturitReady();
    await emailService.sendPrescriptionDoctorAttestationEmail({
      email: input.attestation.doctorEmail,
      patientName: input.patientName,
      token: input.token,
      expiresAt: input.expiresAt,
    });
    return {
      externalSessionId,
      externalReference: `signaturit-pending-${externalSessionId}`,
      metadata: {
        docaposteFlow: true,
        integration: "signaturit",
        status: "pending_signature",
        sandbox: !productionSignaturit,
        signaturit: productionSignaturit,
        note:
          "Paper-upload attestation only — not a CPAM ordonnance sécurisée submission.",
      },
    };
  },

  enrichValidation(
    attestation: PrescriptionDoctorAttestationRow,
  ): PrescriptionTrustValidationEnrichment {
    const signatureCompleted = hasQualifiedProviderSignature(attestation);
    const productionSignaturit = isDocapostePrescriptionSignaturitReady();
    if (productionSignaturit) {
      return {
        providerId: "docaposte",
        requiresExternalSigning: true,
        signingMode: "oauth_redirect",
        signingUrl:
          `/api/docaposte/signaturit/prescription-attestation?token=${encodeURIComponent(attestation.token)}`,
        signatureCompleted,
        providerLabel: "Docaposte / Signaturit (ex-Universign)",
      };
    }
    return {
      providerId: "docaposte",
      requiresExternalSigning: true,
      signingMode: "sandbox_post",
      signingEndpoint: "/api/prescriptions/trust/providers/docaposte/sign",
      signatureCompleted,
      providerLabel: "Docaposte / Signaturit (ex-Universign)",
    };
  },

  async assertCanAttest({ attestation }): Promise<void> {
    if (hasQualifiedProviderSignature(attestation)) return;
    throw new Error(
      "Docaposte / Signaturit qualified signature is required before attesting",
    );
  },

  async handleCallback(payload) {
    const token = String(payload.token ?? payload.externalReference ?? "").trim();
    if (!token) return null;
    return {
      token,
      outcome: payload.outcome === "declined" ? "declined" : "attested",
      metadata: {
        docaposteCallback: true,
        providerSignature: {
          status: "signed",
          sessionId: String(payload.sessionId ?? crypto.randomUUID()),
          verificationId: String(payload.verificationId ?? "callback"),
          signedAt: new Date().toISOString(),
          provider: "docaposte",
          sandbox: true,
        },
      },
    };
  },
};

export async function applyPrescriptionTrustProviderSignature(
  attestationId: string,
  providerId: "mock" | "luxtrust" | "docaposte",
  context: { doctorEmail: string; rpps?: string | null },
): Promise<QualifiedPrescriptionTrustSignature> {
  if (providerId === "luxtrust") {
    return await completeLuxTrustPrescriptionSignature({
      attestationId,
      doctorEmail: context.doctorEmail,
    });
  }
  if (providerId === "docaposte") {
    return await completeDocapostePrescriptionSignature({
      attestationId,
      doctorEmail: context.doctorEmail,
      rpps: context.rpps,
    });
  }

  const signature = await simulateDevSignature("mock");
  const { prescriptionDoctorAttestationRepository } = await import(
    "../../repositories/prescriptionDoctorAttestationRepository.ts"
  );
  await prescriptionDoctorAttestationRepository.updateAttestationMetadata(
    attestationId,
    { providerSignature: signature },
  );
  return signature;
}

/** @deprecated Use applyPrescriptionTrustProviderSignature */
export async function applyMockProviderSignature(
  attestationId: string,
  providerId: "mock" | "luxtrust",
): Promise<Record<string, unknown>> {
  const signature = await applyPrescriptionTrustProviderSignature(
    attestationId,
    providerId,
    { doctorEmail: "" },
  );
  return signature as unknown as Record<string, unknown>;
}
