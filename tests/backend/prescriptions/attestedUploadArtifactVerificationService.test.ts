import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";
import {
  AttestedUploadArtifactVerificationService,
} from "../../../backend/modules/prescriptions/services/attestedUploadArtifactVerificationService.ts";
import { prescriptionDocumentAttestedArtifactRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionDocumentAttestedArtifactRepository.ts";
import { prescriptionDocumentRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionDocumentRepository.ts";
import { prescriptionDoctorAttestationRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionDoctorAttestationRepository.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type { AttestedUploadSnapshotV1 } from "../../../backend/modules/prescriptions/types/attestedUploadArtifact.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const DOCUMENT_ID = "99999999-9999-4999-8999-999999999999";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_PATIENT_ID = "33333333-3333-4333-8333-333333333333";
const VERIFY_REF = "abc123verifyref0000000000000001";

function sampleSnapshot(): AttestedUploadSnapshotV1 {
  return {
    schemaVersion: 1,
    documentId: DOCUMENT_ID,
    attestationId: "11111111-1111-4111-8111-111111111111",
    attestedAt: "2026-06-01T12:00:00.000Z",
    patient: { displayName: "Patient Test" },
    prescriber: {
      displayName: "Dr Test",
      email: "dr@test.com",
      professionalId: null,
      professionalIdType: null,
    },
    trust: {
      provider: "email_link",
      signingLevel: "email_confirmation",
      providerVerificationId: null,
      providerSignedAt: null,
    },
    originalDocument: {
      sha256: "sha-doc",
      mimeType: "application/pdf",
    },
    documentVerification: {
      uploadReference: "UP-99999999",
      verificationReference: VERIFY_REF,
      verificationPath: `/api/prescriptions/upload-document-verify/${VERIFY_REF}`,
      qrPayloadVersion: 1,
      barcodePayloadVersion: 1,
      prescriptionBarcodePayload: "UP-99999999",
      professionalIdBarcodePayload: null,
    },
  };
}

function sampleArtifact() {
  return {
    id: "artifact-1",
    prescriptionDocumentId: DOCUMENT_ID,
    attestationId: "11111111-1111-4111-8111-111111111111",
    contentSource: "attestation_metadata_only" as const,
    snapshotJson: sampleSnapshot(),
    snapshotHash: "a".repeat(64),
    verificationReference: VERIFY_REF,
    verificationPath: `/api/prescriptions/upload-document-verify/${VERIFY_REF}`,
    renderedPdfR2Key: null,
    status: "active" as const,
    createdAt: "2026-06-01T12:00:00.000Z",
  };
}

function patientActor(): PrescriptionActor {
  return {
    userId: PATIENT_ID,
    role: "patient",
    tenantId: "tenant-1",
    membershipId: "membership-1",
  };
}

Deno.test("verifyByReference returns valid public payload", testOpts, async () => {
  const service = new AttestedUploadArtifactVerificationService();
  const originalGet = prescriptionDocumentAttestedArtifactRepository
    .getByVerificationReference;

  prescriptionDocumentAttestedArtifactRepository.getByVerificationReference =
    async () => sampleArtifact();

  try {
    const result = await service.verifyByReference(VERIFY_REF);
    assertEquals(result.valid, true);
    assertEquals(result.uploadReference, "UP-99999999");
    assertEquals(result.trustProvider, "email_link");
    assertEquals(result.contentSource, "attestation_metadata_only");
    assertEquals(result.snapshotHashPrefix, "a".repeat(32));
  } finally {
    prescriptionDocumentAttestedArtifactRepository.getByVerificationReference =
      originalGet;
  }
});

Deno.test("verifyByReference returns invalid when artifact missing", testOpts, async () => {
  const service = new AttestedUploadArtifactVerificationService();
  const originalGet = prescriptionDocumentAttestedArtifactRepository
    .getByVerificationReference;

  prescriptionDocumentAttestedArtifactRepository.getByVerificationReference =
    async () => null;

  try {
    const result = await service.verifyByReference("missing-ref");
    assertEquals(result.valid, false);
    assertEquals(result.attestedAt, null);
  } finally {
    prescriptionDocumentAttestedArtifactRepository.getByVerificationReference =
      originalGet;
  }
});

Deno.test("getForDocument allows patient owner", testOpts, async () => {
  const service = new AttestedUploadArtifactVerificationService();
  const originalDocumentGet = prescriptionDocumentRepository.getById;
  const originalActiveGet = prescriptionDocumentAttestedArtifactRepository
    .getActiveByDocumentId;

  prescriptionDocumentRepository.getById = async () => ({
    id: DOCUMENT_ID,
    prescriptionId: null,
    patientId: PATIENT_ID,
    uploadedByUserId: PATIENT_ID,
    originalFileUrl: "https://example.com/file",
    originalFileKey: "key",
    originalFileHash: "sha-doc",
    mimeType: "application/pdf",
    fileSize: 100,
    uploadSource: "patient_app",
    trustStatus: "DOCTOR_ATTESTED" as never,
    ocrStatus: "COMPLETED",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-06-01T12:00:00.000Z",
  });

  prescriptionDocumentAttestedArtifactRepository.getActiveByDocumentId =
    async () => sampleArtifact();

  try {
    const view = await service.getForDocument(patientActor(), DOCUMENT_ID);
    assertEquals(view.artifact.id, "artifact-1");
    assertEquals(view.artifact.snapshot.schemaVersion, 1);
    assertEquals(view.qrPayload.includes(VERIFY_REF), true);
  } finally {
    prescriptionDocumentRepository.getById = originalDocumentGet;
    prescriptionDocumentAttestedArtifactRepository.getActiveByDocumentId =
      originalActiveGet;
  }
});

Deno.test("getForDocument denies other patient", testOpts, async () => {
  const service = new AttestedUploadArtifactVerificationService();
  const originalDocumentGet = prescriptionDocumentRepository.getById;

  prescriptionDocumentRepository.getById = async () => ({
    id: DOCUMENT_ID,
    prescriptionId: null,
    patientId: PATIENT_ID,
    uploadedByUserId: PATIENT_ID,
    originalFileUrl: "https://example.com/file",
    originalFileKey: "key",
    originalFileHash: "sha-doc",
    mimeType: "application/pdf",
    fileSize: 100,
    uploadSource: "patient_app",
    trustStatus: "DOCTOR_ATTESTED" as never,
    ocrStatus: "COMPLETED",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-06-01T12:00:00.000Z",
  });

  try {
    await assertRejects(
      () =>
        service.getForDocument(
          {
            userId: OTHER_PATIENT_ID,
            role: "patient",
            tenantId: "tenant-1",
            membershipId: "membership-1",
          },
          DOCUMENT_ID,
        ),
      Error,
      "Attested artifact not found",
    );
  } finally {
    prescriptionDocumentRepository.getById = originalDocumentGet;
  }
});

Deno.test("getForDocument allows attesting doctor by email", testOpts, async () => {
  const service = new AttestedUploadArtifactVerificationService();
  const originalDocumentGet = prescriptionDocumentRepository.getById;
  const originalActiveGet = prescriptionDocumentAttestedArtifactRepository
    .getActiveByDocumentId;
  const originalAttestationGet = prescriptionDoctorAttestationRepository
    .getLatestByDocumentId;

  prescriptionDocumentRepository.getById = async () => ({
    id: DOCUMENT_ID,
    prescriptionId: null,
    patientId: PATIENT_ID,
    uploadedByUserId: PATIENT_ID,
    originalFileUrl: "https://example.com/file",
    originalFileKey: "key",
    originalFileHash: "sha-doc",
    mimeType: "application/pdf",
    fileSize: 100,
    uploadSource: "patient_app",
    trustStatus: "DOCTOR_ATTESTED" as never,
    ocrStatus: "COMPLETED",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-06-01T12:00:00.000Z",
  });

  prescriptionDoctorAttestationRepository.getLatestByDocumentId = async () => ({
    id: "att-1",
    prescriptionDocumentId: DOCUMENT_ID,
    doctorEmailLookupId: null,
    doctorEmail: "dr@test.com",
    matchedDoctorId: null,
    token: "tok",
    status: "attested",
    provider: "email_link",
    requestedByPatientId: PATIENT_ID,
    requestedAt: "2026-01-01T00:00:00Z",
    expiresAt: "2026-01-04T00:00:00Z",
    openedAt: null,
    attestedAt: "2026-06-01T12:00:00.000Z",
    declinedAt: null,
    externalSessionId: null,
    externalReference: null,
    attestationMetadata: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-06-01T12:00:00.000Z",
  });

  prescriptionDocumentAttestedArtifactRepository.getActiveByDocumentId =
    async () => sampleArtifact();

  const originalQuery = postgresService.query.bind(postgresService);
  postgresService.query = async (sql: string, params?: unknown[]) => {
    if (sql.includes("SELECT email FROM auth.users")) {
      return { rows: [{ email: "dr@test.com" }] };
    }
    return originalQuery(sql, params);
  };

  try {
    const view = await service.getForDocument(
      {
        userId: "44444444-4444-4444-8444-444444444444",
        role: "doctor",
        tenantId: "tenant-doc",
        membershipId: "membership-doc",
      },
      DOCUMENT_ID,
    );
    assertEquals(view.artifact.id, "artifact-1");
  } finally {
    postgresService.query = originalQuery;
    prescriptionDocumentRepository.getById = originalDocumentGet;
    prescriptionDocumentAttestedArtifactRepository.getActiveByDocumentId =
      originalActiveGet;
    prescriptionDoctorAttestationRepository.getLatestByDocumentId =
      originalAttestationGet;
  }
});
