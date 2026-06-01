import {
  buildAttestedUploadArtifactPdfObjectKey,
  r2IsConfigured,
  r2PutObject,
} from "../../../shared/services/r2StorageService.ts";
import { prescriptionDocumentAttestedArtifactRepository } from "../repositories/prescriptionDocumentAttestedArtifactRepository.ts";
import type { PrescriptionDocumentAttestedArtifactRow } from "../types/attestedUploadArtifact.types.ts";
import { buildUploadDocumentVerificationPath } from "./attestedUploadArtifactSnapshot.ts";
import { renderAttestedUploadArtifactPdf } from "./attestedUploadArtifactPdfRenderer.ts";
import { isPrescriptionAttestedArtifactPdfEnabled } from "./prescriptionAttestedArtifactConfig.ts";

function apiBaseUrl(): string {
  return (
    Deno.env.get("MEDILOOP_PUBLIC_API_BASE") ??
    Deno.env.get("PUBLIC_API_BASE") ??
    "http://localhost:8000"
  ).replace(/\/$/, "");
}

export function buildAttestedUploadVerificationUrl(
  verificationReference: string,
): string {
  return `${apiBaseUrl()}${
    buildUploadDocumentVerificationPath(verificationReference)
  }`;
}

export const attestedUploadArtifactPdfService = {
  isEnabled(): boolean {
    return isPrescriptionAttestedArtifactPdfEnabled() && r2IsConfigured();
  },

  async renderAndStore(input: {
    artifact: PrescriptionDocumentAttestedArtifactRow;
    patientId: string;
    verificationUrl?: string;
  }): Promise<PrescriptionDocumentAttestedArtifactRow | null> {
    if (!this.isEnabled()) return null;

    const verificationUrl = input.verificationUrl ??
      buildAttestedUploadVerificationUrl(input.artifact.verificationReference);

    const pdfBytes = await renderAttestedUploadArtifactPdf({
      snapshot: input.artifact.snapshotJson,
      contentSource: input.artifact.contentSource,
      verificationUrl,
    });

    const key = buildAttestedUploadArtifactPdfObjectKey(
      input.patientId,
      input.artifact.prescriptionDocumentId,
      input.artifact.id,
    );

    await r2PutObject(key, pdfBytes, "application/pdf");

    return await prescriptionDocumentAttestedArtifactRepository
      .updateRenderedPdfR2Key(input.artifact.id, key);
  },
};
