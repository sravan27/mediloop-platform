import { performLuxTrustPrescriptionTrustAuth } from "../../../auth/services/luxtrustSandboxService.ts";
import { prescriptionDoctorAttestationRepository } from "../../repositories/prescriptionDoctorAttestationRepository.ts";
import type { QualifiedPrescriptionTrustSignature } from "../qualifiedPrescriptionTrustSignature.ts";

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
