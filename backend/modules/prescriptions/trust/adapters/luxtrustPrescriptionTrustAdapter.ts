import { prescriptionDoctorAttestationRepository } from "../../repositories/prescriptionDoctorAttestationRepository.ts";
import { performLuxTrustPrescriptionTrustAuth } from "../../../auth/services/luxtrustSandboxService.ts";
import type { QualifiedPrescriptionTrustSignature } from "../qualifiedPrescriptionTrustSignature.ts";

export async function completeLuxTrustPrescriptionSignatureFromOAuth(input: {
  attestationId: string;
  doctorEmail: string;
  sessionId: string;
  verificationId: string;
  profile?: Record<string, unknown> | null;
  externalReference?: string | null;
}): Promise<QualifiedPrescriptionTrustSignature> {
  const signature: QualifiedPrescriptionTrustSignature = {
    status: "signed",
    sessionId: input.sessionId,
    verificationId: input.verificationId,
    signedAt: new Date().toISOString(),
    provider: "luxtrust",
    sandbox: false,
    profile: input.profile ?? null,
    externalReference: input.externalReference ?? input.sessionId,
  };

  await prescriptionDoctorAttestationRepository.updateAttestationMetadata(
    input.attestationId,
    { providerSignature: signature },
  );

  return signature;
}

export async function completeLuxTrustPrescriptionSignature(input: {
  attestationId: string;
  doctorEmail: string;
}): Promise<QualifiedPrescriptionTrustSignature> {
  const auth = await performLuxTrustPrescriptionTrustAuth({
    attestationId: input.attestationId,
    doctorEmail: input.doctorEmail,
  });

  const signature: QualifiedPrescriptionTrustSignature = {
    status: "signed",
    sessionId: auth.sessionId,
    verificationId: auth.verificationId,
    signedAt: auth.timestamp,
    provider: "luxtrust",
    sandbox: true,
    profile: auth.profile,
    externalReference: auth.sessionId,
  };

  await prescriptionDoctorAttestationRepository.updateAttestationMetadata(
    input.attestationId,
    { providerSignature: signature },
  );

  return signature;
}
