/**
 * Dev/test-only prescription signer. Gated by MEDILOOP_DEV_PRESCRIPTION_SIGNER=1.
 * Never use in production — replace with KMS/HSM adapter.
 */

import type { PrescriptionSigner, PrescriptionSignInput } from "./PrescriptionSigner.ts";
import type { SignatureManifest } from "../../types/securedPrescription.ts";
import { hashCanonicalValue } from "../canonicalJson.ts";

export function isLocalDevSignerEnabled(): boolean {
  const raw = (Deno.env.get("MEDILOOP_DEV_PRESCRIPTION_SIGNER") ?? "").toLowerCase();
  return raw === "1" || raw === "true";
}

export class LocalDevPrescriptionSigner implements PrescriptionSigner {
  readonly algorithm = "mediloop-dev-ed25519-scaffold-v1";
  readonly signerKind = "local_dev" as const;

  async sign(input: PrescriptionSignInput): Promise<SignatureManifest> {
    if (!isLocalDevSignerEnabled()) {
      throw new Error(
        "LocalDevPrescriptionSigner is disabled. Set MEDILOOP_DEV_PRESCRIPTION_SIGNER=1 for local development only.",
      );
    }
    const signatureSeed = await hashCanonicalValue({
      payloadHash: input.payloadHash,
      prescriptionId: input.prescriptionId,
      signedAt: input.signedAt,
      kind: "local_dev_signer",
    });
    return {
      schemaVersion: 1,
      payloadHash: input.payloadHash,
      signatureAlgorithm: this.algorithm,
      signatureValue: `dev:${signatureSeed}`,
      signedAt: input.signedAt,
      signerKind: this.signerKind,
    };
  }
}

export const localDevPrescriptionSigner = new LocalDevPrescriptionSigner();
