import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  attestedUploadArtifactBuilderService,
} from "../../../backend/modules/prescriptions/attestedArtifact/attestedUploadArtifactBuilderService.ts";
import { prescriptionDoctorAttestationRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionDoctorAttestationRepository.ts";
import { prescriptionDocumentAttestedArtifactRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionDocumentAttestedArtifactRepository.ts";
import { prescriptionDocumentRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionDocumentRepository.ts";
import { prescriptionOcrRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionOcrRepository.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const DOCUMENT_ID = "99999999-9999-4999-8999-999999999999";
const ATTESTATION_ID = "11111111-1111-4111-8111-111111111111";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";

const ORIGINAL_ENV = Deno.env.get("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED");

function restoreEnv() {
  if (ORIGINAL_ENV == null) {
    Deno.env.delete("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED");
  } else {
    Deno.env.set("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED", ORIGINAL_ENV);
  }
}

Deno.test({
  name: "buildAndPersist returns existing active artifact for same attestation",
  ...testOpts,
  fn: async () => {
    Deno.env.set("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED", "1");
    try {
      const existingArtifact = {
        id: "artifact-1",
        prescriptionDocumentId: DOCUMENT_ID,
        attestationId: ATTESTATION_ID,
        contentSource: "attestation_metadata_only" as const,
        snapshotJson: { schemaVersion: 1 } as never,
        snapshotHash: "hash",
        verificationReference: "ref",
        verificationPath: "/api/prescriptions/upload-document-verify/ref",
        renderedPdfR2Key: null,
        status: "active" as const,
        createdAt: "2026-06-01T12:00:00.000Z",
      };

      const originalAttestationGet = prescriptionDoctorAttestationRepository.getById;
      const originalActiveGet = prescriptionDocumentAttestedArtifactRepository
        .getActiveByDocumentId;

      prescriptionDoctorAttestationRepository.getById = async () => ({
        id: ATTESTATION_ID,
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
        async () => existingArtifact;

      let insertCalled = false;
      prescriptionDocumentAttestedArtifactRepository.insertArtifact = async () => {
        insertCalled = true;
        return existingArtifact;
      };

      const result = await attestedUploadArtifactBuilderService.buildAndPersist({
        prescriptionDocumentId: DOCUMENT_ID,
        attestationId: ATTESTATION_ID,
      });

      assertEquals(result.id, "artifact-1");
      assertEquals(insertCalled, false);

      prescriptionDoctorAttestationRepository.getById = originalAttestationGet;
      prescriptionDocumentAttestedArtifactRepository.getActiveByDocumentId =
        originalActiveGet;
    } finally {
      restoreEnv();
    }
  },
});

Deno.test({
  name: "buildAndPersist rejects when feature disabled",
  ...testOpts,
  fn: async () => {
    Deno.env.delete("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED");
    try {
      await assertRejects(
        () =>
          attestedUploadArtifactBuilderService.buildAndPersist({
            prescriptionDocumentId: DOCUMENT_ID,
            attestationId: ATTESTATION_ID,
          }),
        Error,
        "disabled",
      );
    } finally {
      restoreEnv();
    }
  },
});

Deno.test({
  name: "buildAndPersist creates artifact for attestation_metadata_only",
  ...testOpts,
  fn: async () => {
    Deno.env.set("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED", "1");
    try {
      const originalAttestationGet = prescriptionDoctorAttestationRepository.getById;
      const originalActiveGet = prescriptionDocumentAttestedArtifactRepository
        .getActiveByDocumentId;
      const originalDocumentGet = prescriptionDocumentRepository.getById;
      const originalOcrGet = prescriptionOcrRepository.getOcrResultByDocumentId;
      const originalSupersede = prescriptionDocumentAttestedArtifactRepository
        .supersedeActiveForDocument;
      const originalInsertArtifact = prescriptionDocumentAttestedArtifactRepository
        .insertArtifact;
      const originalTrustEvent = prescriptionDocumentRepository.insertTrustEvent;

      prescriptionDoctorAttestationRepository.getById = async () => ({
        id: ATTESTATION_ID,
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
        async () => null;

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
        ocrStatus: "SKIPPED",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-06-01T12:00:00.000Z",
      });

      prescriptionOcrRepository.getOcrResultByDocumentId = async () => null;

      let trustEventType = "";
      prescriptionDocumentAttestedArtifactRepository.supersedeActiveForDocument =
        async () => 0;
      prescriptionDocumentAttestedArtifactRepository.insertArtifact = async (
        input,
      ) => ({
        id: "artifact-new",
        prescriptionDocumentId: input.prescriptionDocumentId,
        attestationId: input.attestationId,
        contentSource: input.contentSource,
        snapshotJson: input.snapshotJson,
        snapshotHash: input.snapshotHash,
        verificationReference: input.verificationReference,
        verificationPath: input.verificationPath,
        renderedPdfR2Key: null,
        status: "active",
        createdAt: "2026-06-01T12:00:00.000Z",
      });
      prescriptionDocumentRepository.insertTrustEvent = async (input) => {
        trustEventType = input.eventType;
        return {
          id: "evt-1",
          prescriptionDocumentId: DOCUMENT_ID,
          eventType: input.eventType,
          actorType: input.actorType,
          actorId: null,
          actorEmail: null,
          provider: input.provider ?? null,
          metadata: input.metadata ?? null,
          createdAt: "2026-06-01T12:00:00.000Z",
        };
      };

      const { postgresService } = await import(
        "../../../backend/shared/services/postgresService.ts"
      );
      const originalQuery = postgresService.query.bind(postgresService);
      postgresService.query = async (sql: string) => {
        if (sql.includes("full_name FROM auth.users")) {
          return { rows: [{ full_name: "Patient Test" }] };
        }
        return originalQuery(sql);
      };

      const artifact = await attestedUploadArtifactBuilderService.buildAndPersist({
        prescriptionDocumentId: DOCUMENT_ID,
        attestationId: ATTESTATION_ID,
      });

      assertEquals(artifact.id, "artifact-new");
      assertEquals(artifact.contentSource, "attestation_metadata_only");
      assertEquals(trustEventType, "ATTESTED_DIGITAL_ARTIFACT_CREATED");

      postgresService.query = originalQuery;
      prescriptionDoctorAttestationRepository.getById = originalAttestationGet;
      prescriptionDocumentAttestedArtifactRepository.getActiveByDocumentId =
        originalActiveGet;
      prescriptionDocumentRepository.getById = originalDocumentGet;
      prescriptionOcrRepository.getOcrResultByDocumentId = originalOcrGet;
      prescriptionDocumentAttestedArtifactRepository.supersedeActiveForDocument =
        originalSupersede;
      prescriptionDocumentAttestedArtifactRepository.insertArtifact =
        originalInsertArtifact;
      prescriptionDocumentRepository.insertTrustEvent = originalTrustEvent;
    } finally {
      restoreEnv();
    }
  },
});
