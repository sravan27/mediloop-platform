import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildUploadDocumentReference,
  buildUploadDocumentVerificationPath,
  ocrHasPrescriberHints,
  resolveAttestedUploadContentSource,
  resolveAttestedUploadSigningLevel,
} from "../../../backend/modules/prescriptions/attestedArtifact/attestedUploadArtifactSnapshot.ts";
import type { PrescriptionDoctorAttestationRow } from "../../../backend/modules/prescriptions/types/prescriptionTrust.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test("buildUploadDocumentReference uses document id prefix", testOpts, () => {
  assertEquals(
    buildUploadDocumentReference("abcdef12-3456-7890-abcd-ef1234567890"),
    "UP-ABCDEF12",
  );
});

Deno.test("resolveAttestedUploadContentSource prefers linked snapshot", testOpts, () => {
  assertEquals(
    resolveAttestedUploadContentSource({
      hasLinkedSignedSnapshot: true,
      ocr: null,
    }),
    "linked_e_prescription",
  );
  assertEquals(
    resolveAttestedUploadContentSource({
      hasLinkedSignedSnapshot: false,
      ocr: {
        extractedDoctorEmail: "dr@test.com",
      } as never,
    }),
    "ocr_hints_only",
  );
  assertEquals(
    resolveAttestedUploadContentSource({
      hasLinkedSignedSnapshot: false,
      ocr: null,
    }),
    "attestation_metadata_only",
  );
});

Deno.test("ocrHasPrescriberHints detects OCR fields", testOpts, () => {
  assertEquals(ocrHasPrescriberHints(null), false);
  assertEquals(
    ocrHasPrescriberHints({ extractedRpps: "12345678901" } as never),
    true,
  );
});

Deno.test("resolveAttestedUploadSigningLevel maps email_link", testOpts, () => {
  const attestation = {
    attestationMetadata: null,
  } as PrescriptionDoctorAttestationRow;
  assertEquals(
    resolveAttestedUploadSigningLevel("email_link", attestation),
    "email_confirmation",
  );
});

Deno.test(
  "buildUploadDocumentVerificationPath uses upload verify prefix",
  testOpts,
  () => {
    assertEquals(
      buildUploadDocumentVerificationPath("abc123"),
      "/api/prescriptions/upload-document-verify/abc123",
    );
  },
);
