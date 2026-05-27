import {
  assertEquals,
  assertMatch,
  assertThrows,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  assertSafeBarcodePayload,
  assertSafeQrPayload,
  buildDocumentVerificationMetadata,
  buildPrescriptionReference,
  buildQrPayload,
  buildVerificationReference,
  prescriptionBarcodesEnabled,
} from "../../../backend/modules/prescriptions/document/prescriptionDocumentVerification.ts";
import type { Prescription } from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = {
  sanitizeResources: false,
  sanitizeOps: false,
  permissions: { env: true },
} as const;
function fakeRx(overrides: Partial<Prescription> = {}): Prescription {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    countryCode: "LU",
    patientId: "22222222-2222-4222-8222-222222222222",
    animalId: null,
    prescriberUserId: "33333333-3333-4333-8333-333333333333",
    professionalTenantId: "44444444-4444-4444-8444-444444444444",
    createdByMembershipId: "55555555-5555-4555-8555-555555555555",
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "one_off",
    status: "signed",
    secureControlStatus: "not_secure",
    officialSystemStatus: "not_submitted",
    prescriptionSecurityLevel: "internal",
    jurisdiction: "LU",
    officialSubmissionStatus: "not_applicable",
    clinicalContext: null,
    officialPrescriptionId: null,
    officialPrescriptionQrPayloadRef: null,
    signedDocumentFileId: null,
    expiresAt: null,
    signedAt: "2026-05-19T10:00:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-19T09:00:00.000Z",
    updatedAt: "2026-05-19T10:00:00.000Z",
    ...overrides,
  } as Prescription;
}

Deno.test({
  ...testOpts,
  name: "buildVerificationReference — 32-char prefix of snapshot hash",
  fn() {
    const hash = "a".repeat(64);
    assertEquals(buildVerificationReference(hash).length, 32);
  },
});

Deno.test({
  ...testOpts,
  name: "buildDocumentVerificationMetadata — barcode payloads are references only",
  fn() {
    const hash = "b".repeat(64);
    const meta = buildDocumentVerificationMetadata({
      prescription: fakeRx({ countryCode: "LU" }),
      signedAt: "2026-05-19T10:00:00.000Z",
      snapshotHash: hash,
      prescriberAssets: {
        licenseNumber: "LU-998877",
        doctorLogoR2Key: "logo/key",
        doctorSignatureR2Key: "sig/key",
        profileUpdatedAt: "2026-05-19T08:00:00.000Z",
      },
    });

    assertEquals(meta.jurisdictionCountry, "LU");
    assertEquals(meta.doctorProfessionalIdType, "LU_PROFESSIONAL_ID");
    assertEquals(meta.prescriptionReference, buildPrescriptionReference(fakeRx().id));
    assertEquals(meta.verificationReference, buildVerificationReference(hash));
    assertEquals(meta.prescriptionBarcodePayload, meta.prescriptionReference);
    assertEquals(meta.professionalIdBarcodePayload, "LU-998877");
    assertEquals(meta.signingLevel, "visual_signature");

    const qr = buildQrPayload("http://localhost:8000", meta);
    assertMatch(qr, /^http:\/\/localhost:8000\/api\/prescriptions\/document-verify\//);
    assertSafeQrPayload(qr);
    assertSafeBarcodePayload(meta.prescriptionBarcodePayload!);
  },
});

Deno.test({
  ...testOpts,
  name: "barcodes disabled when MEDILOOP_PRESCRIPTION_BARCODES_ENABLED=false",
  fn() {
    assertEquals(
      prescriptionBarcodesEnabled({
        get: (k) =>
          k === "MEDILOOP_PRESCRIPTION_BARCODES_ENABLED" ? "false" : undefined,
      }),
      false,
    );
    const meta = buildDocumentVerificationMetadata(
      {
        prescription: fakeRx(),
        signedAt: "2026-05-19T10:00:00.000Z",
        snapshotHash: "c".repeat(64),
        prescriberAssets: {
          licenseNumber: "LU-1",
          doctorLogoR2Key: null,
          doctorSignatureR2Key: null,
          profileUpdatedAt: null,
        },
      },
      {
        get: (k) =>
          k === "MEDILOOP_PRESCRIPTION_BARCODES_ENABLED" ? "false" : undefined,
      },
    );
    assertEquals(meta.barcodesEnabled, false);
    assertEquals(meta.prescriptionBarcodePayload, null);
    assertEquals(meta.professionalIdBarcodePayload, null);
  },
});

Deno.test({
  ...testOpts,
  name: "assertSafeQrPayload — rejects clinical tokens in URL",
  fn() {
    assertThrows(
      () => assertSafeQrPayload("https://x.test/verify?patientId=abc"),
      Error,
    );
  },
});
