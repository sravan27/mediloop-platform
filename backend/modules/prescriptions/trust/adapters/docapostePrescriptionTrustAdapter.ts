import { performDocapostePrescriptionTrustAuth } from "../../../auth/services/docaposteSignaturitSandboxService.ts";
import { prescriptionDoctorAttestationRepository } from "../../repositories/prescriptionDoctorAttestationRepository.ts";
import type { QualifiedPrescriptionTrustSignature } from "../qualifiedPrescriptionTrustSignature.ts";

export async function completeDocapostePrescriptionSignature(input: {
  attestationId: string;
  doctorEmail: string;
  rpps?: string | null;
}): Promise<QualifiedPrescriptionTrustSignature> {
  const auth = await performDocapostePrescriptionTrustAuth({
    attestationId: input.attestationId,
    doctorEmail: input.doctorEmail,
    rpps: input.rpps,
  });

  const signature: QualifiedPrescriptionTrustSignature = {
    status: "signed",
    sessionId: auth.sessionId,
    verificationId: auth.verificationId,
    signedAt: auth.timestamp,
    provider: "docaposte",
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
