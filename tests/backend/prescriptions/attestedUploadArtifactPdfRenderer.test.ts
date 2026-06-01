import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { renderAttestedUploadArtifactPdf } from "../../../backend/modules/prescriptions/attestedArtifact/attestedUploadArtifactPdfRenderer.ts";
import type { AttestedUploadSnapshotV1 } from "../../../backend/modules/prescriptions/types/attestedUploadArtifact.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function sampleSnapshot(): AttestedUploadSnapshotV1 {
  return {
    schemaVersion: 1,
    documentId: "99999999-9999-4999-8999-999999999999",
    attestationId: "11111111-1111-4111-8111-111111111111",
    attestedAt: "2026-06-01T12:00:00.000Z",
    patient: { displayName: "Patient Test" },
    prescriber: {
      displayName: "Dr Test",
      email: "dr@test.com",
      professionalId: "12345",
      professionalIdType: "RPPS",
    },
    trust: {
      provider: "email_link",
      signingLevel: "email_confirmation",
      providerVerificationId: null,
      providerSignedAt: null,
    },
    originalDocument: {
      sha256: "a".repeat(64),
      mimeType: "application/pdf",
    },
    clinical: {
      prescriptionId: "rx-1",
      signedSnapshotId: "snap-1",
      items: [
        {
          medicationDisplay: "Paracetamol 500mg",
          dosageSummary: "1 tablet",
          quantity: "20",
        },
      ],
      jurisdiction: "LU",
      signedAt: "2026-06-01T10:00:00.000Z",
    },
    documentVerification: {
      uploadReference: "UP-99999999",
      verificationReference: "verify-ref",
      verificationPath: "/api/prescriptions/upload-document-verify/verify-ref",
      qrPayloadVersion: 1,
      barcodePayloadVersion: 1,
      prescriptionBarcodePayload: "UP-99999999",
      professionalIdBarcodePayload: "12345",
    },
  };
}

Deno.test({
  name: "renderAttestedUploadArtifactPdf returns valid PDF bytes",
  ...testOpts,
  fn: async () => {
    const bytes = await renderAttestedUploadArtifactPdf({
      snapshot: sampleSnapshot(),
      contentSource: "linked_e_prescription",
      verificationUrl: "https://api.example.com/api/prescriptions/upload-document-verify/verify-ref",
    });
    assert(bytes.length > 500);
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    assertEquals(header, "%PDF-");
  },
});
