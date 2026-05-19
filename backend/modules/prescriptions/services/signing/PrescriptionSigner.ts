import type { SignatureManifest } from "../../types/securedPrescription.ts";

export interface PrescriptionSignInput {
  payloadHash: string;
  prescriptionId: string;
  signedAt: string;
}

export interface PrescriptionSigner {
  readonly algorithm: string;
  readonly signerKind: SignatureManifest["signerKind"];
  sign(input: PrescriptionSignInput): Promise<SignatureManifest>;
}
