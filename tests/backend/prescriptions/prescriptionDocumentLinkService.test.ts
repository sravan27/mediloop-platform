/**
 * Unit tests for linking patient uploads to e-prescriptions.
 */
import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PrescriptionRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionRepository.ts";
import {
  linkDocumentToPrescription,
  tryAutoLinkSingleRecentUpload,
} from "../../../backend/modules/prescriptions/services/prescriptionDocumentLinkService.ts";
import { PrescriptionUploadServiceError } from "../../../backend/modules/prescriptions/services/prescriptionUploadService.ts";
import type { Prescription } from "../../../backend/modules/prescriptions/types/index.ts";
import {
  PrescriptionTrustStatus,
  type PrescriptionDocumentRow,
} from "../../../backend/modules/prescriptions/types/prescriptionTrust.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const DOC_ID = "33333333-3333-4333-8333-333333333333";
const RX_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_RX_ID = "44444444-4444-4444-8444-444444444444";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_PATIENT = "55555555-5555-4555-8555-555555555555";
const ACTOR_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function fakeDocument(
  overrides: Partial<PrescriptionDocumentRow> = {},
): PrescriptionDocumentRow {
  return {
    id: DOC_ID,
    prescriptionId: null,
    patientId: PATIENT_ID,
    uploadedByUserId: PATIENT_ID,
    originalFileUrl: "https://example.test/doc.pdf",
    originalFileKey: "patients/x/doc.pdf",
    originalFileHash: "a".repeat(64),
    mimeType: "application/pdf",
    fileSize: 1024,
    uploadSource: "patient_dashboard",
    trustStatus: PrescriptionTrustStatus.INTEGRITY_PROTECTED,
    ocrStatus: "COMPLETED",
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  };
}

function fakeRx(overrides: Partial<Prescription> = {}): Prescription {
  return {
    id: RX_ID,
    countryCode: "LU",
    patientId: PATIENT_ID,
    animalId: null,
    prescriberUserId: "66666666-6666-4666-8666-666666666666",
    professionalTenantId: "77777777-7777-4777-8777-777777777777",
    createdByMembershipId: "88888888-8888-4888-8888-888888888888",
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

function fakePrescriptionRepo(
  rx: Prescription | null,
): PrescriptionRepository {
  return {
    findById: async () => rx,
  } as never;
}

async function withLinkRepoMocks<T>(
  setup: (repos: {
    prescriptionDocumentRepository: typeof import("../../../backend/modules/prescriptions/repositories/prescriptionDocumentRepository.ts")["prescriptionDocumentRepository"];
  }) => void,
  fn: () => Promise<T>,
): Promise<T> {
  const { prescriptionDocumentRepository } = await import(
    "../../../backend/modules/prescriptions/repositories/prescriptionDocumentRepository.ts"
  );

  const originals = {
    getByIdForPatient: prescriptionDocumentRepository.getByIdForPatient,
    findByPrescriptionId: prescriptionDocumentRepository.findByPrescriptionId,
    linkToPrescription: prescriptionDocumentRepository.linkToPrescription,
    insertTrustEvent: prescriptionDocumentRepository.insertTrustEvent,
    listUnlinkedByPatientSince:
      prescriptionDocumentRepository.listUnlinkedByPatientSince,
  };

  setup({ prescriptionDocumentRepository });

  try {
    return await fn();
  } finally {
    prescriptionDocumentRepository.getByIdForPatient = originals.getByIdForPatient;
    prescriptionDocumentRepository.findByPrescriptionId =
      originals.findByPrescriptionId;
    prescriptionDocumentRepository.linkToPrescription = originals.linkToPrescription;
    prescriptionDocumentRepository.insertTrustEvent = originals.insertTrustEvent;
    prescriptionDocumentRepository.listUnlinkedByPatientSince =
      originals.listUnlinkedByPatientSince;
  }
}

Deno.test({
  name: "linkDocumentToPrescription — links unlinked upload to signed rx",
  ...testOpts,
  fn: async () => {
    await withLinkRepoMocks(({ prescriptionDocumentRepository }) => {
      prescriptionDocumentRepository.getByIdForPatient = async () =>
        fakeDocument();
      prescriptionDocumentRepository.findByPrescriptionId = async () => null;
      prescriptionDocumentRepository.linkToPrescription = async () =>
        fakeDocument({ prescriptionId: RX_ID });
      prescriptionDocumentRepository.insertTrustEvent = async () => ({
        id: "event-1",
        prescriptionDocumentId: DOC_ID,
        eventType: "PRESCRIPTION_DOCUMENT_LINKED",
        actorType: "patient",
        actorId: ACTOR_ID,
        actorEmail: null,
        provider: null,
        metadata: { prescriptionId: RX_ID },
        createdAt: "2026-05-13T00:00:00.000Z",
      });
    }, async () => {
      const result = await linkDocumentToPrescription({
        documentId: DOC_ID,
        patientId: PATIENT_ID,
        prescriptionId: RX_ID,
        actorUserId: ACTOR_ID,
        prescriptionRepo: fakePrescriptionRepo(fakeRx()),
      });

      assertEquals(result.document.prescriptionId, RX_ID);
      assertEquals(result.linkedPrescription.id, RX_ID);
      assertEquals(result.linkedPrescription.status, "signed");
    });
  },
});

Deno.test({
  name: "linkDocumentToPrescription — idempotent when already linked to same rx",
  ...testOpts,
  fn: async () => {
    await withLinkRepoMocks(({ prescriptionDocumentRepository }) => {
      prescriptionDocumentRepository.getByIdForPatient = async () =>
        fakeDocument({ prescriptionId: RX_ID });
      prescriptionDocumentRepository.findByPrescriptionId = async () =>
        fakeDocument({ prescriptionId: RX_ID });
    }, async () => {
      const result = await linkDocumentToPrescription({
        documentId: DOC_ID,
        patientId: PATIENT_ID,
        prescriptionId: RX_ID,
        actorUserId: ACTOR_ID,
        prescriptionRepo: fakePrescriptionRepo(fakeRx()),
      });

      assertEquals(result.document.prescriptionId, RX_ID);
      assertEquals(result.linkedPrescription.status, "signed");
    });
  },
});

Deno.test({
  name: "linkDocumentToPrescription — rejects cross-patient prescription",
  ...testOpts,
  fn: async () => {
    await withLinkRepoMocks(({ prescriptionDocumentRepository }) => {
      prescriptionDocumentRepository.getByIdForPatient = async () =>
        fakeDocument();
    }, async () => {
      await assertRejects(
        () =>
          linkDocumentToPrescription({
            documentId: DOC_ID,
            patientId: PATIENT_ID,
            prescriptionId: RX_ID,
            actorUserId: ACTOR_ID,
            prescriptionRepo: fakePrescriptionRepo(
              fakeRx({ patientId: OTHER_PATIENT }),
            ),
          }),
        PrescriptionUploadServiceError,
        "You can only link uploads to your own prescriptions",
      );
    });
  },
});

Deno.test({
  name: "linkDocumentToPrescription — rejects when rx already has another upload",
  ...testOpts,
  fn: async () => {
    await withLinkRepoMocks(({ prescriptionDocumentRepository }) => {
      prescriptionDocumentRepository.getByIdForPatient = async () =>
        fakeDocument();
      prescriptionDocumentRepository.findByPrescriptionId = async () =>
        fakeDocument({ id: "other-doc-id" });
    }, async () => {
      await assertRejects(
        () =>
          linkDocumentToPrescription({
            documentId: DOC_ID,
            patientId: PATIENT_ID,
            prescriptionId: RX_ID,
            actorUserId: ACTOR_ID,
            prescriptionRepo: fakePrescriptionRepo(fakeRx()),
          }),
        PrescriptionUploadServiceError,
        "This prescription already has a linked upload",
      );
    });
  },
});

Deno.test({
  name: "tryAutoLinkSingleRecentUpload — links when exactly one recent unlinked upload",
  ...testOpts,
  fn: async () => {
    await withLinkRepoMocks(({ prescriptionDocumentRepository }) => {
      prescriptionDocumentRepository.findByPrescriptionId = async () => null;
      prescriptionDocumentRepository.listUnlinkedByPatientSince = async () => [
        fakeDocument(),
      ];
      prescriptionDocumentRepository.getByIdForPatient = async () =>
        fakeDocument();
      prescriptionDocumentRepository.linkToPrescription = async () =>
        fakeDocument({ prescriptionId: RX_ID });
      prescriptionDocumentRepository.insertTrustEvent = async () => ({
        id: "event-1",
        prescriptionDocumentId: DOC_ID,
        eventType: "PRESCRIPTION_DOCUMENT_LINKED",
        actorType: "patient",
        actorId: ACTOR_ID,
        actorEmail: null,
        provider: null,
        metadata: { prescriptionId: RX_ID },
        createdAt: "2026-05-13T00:00:00.000Z",
      });
    }, async () => {
      const linked = await tryAutoLinkSingleRecentUpload({
        patientId: PATIENT_ID,
        prescriptionId: RX_ID,
        actorUserId: ACTOR_ID,
        prescriptionRepo: fakePrescriptionRepo(fakeRx()),
      });
      assertEquals(linked, true);
    });
  },
});

Deno.test({
  name:
    "tryAutoLinkSingleRecentUpload — returns false when document repository is unavailable",
  ...testOpts,
  fn: async () => {
    await withLinkRepoMocks(({ prescriptionDocumentRepository }) => {
      prescriptionDocumentRepository.findByPrescriptionId = async () => {
        const err = new Error(
          'relation "public.prescription_documents" does not exist',
        ) as Error & { code: string };
        err.code = "42P01";
        throw err;
      };
    }, async () => {
      const linked = await tryAutoLinkSingleRecentUpload({
        patientId: PATIENT_ID,
        prescriptionId: RX_ID,
        actorUserId: ACTOR_ID,
      });
      assertEquals(linked, false);
    });
  },
});

Deno.test({
  name: "tryAutoLinkSingleRecentUpload — skips when zero or multiple candidates",
  ...testOpts,
  fn: async () => {
    await withLinkRepoMocks(({ prescriptionDocumentRepository }) => {
      prescriptionDocumentRepository.findByPrescriptionId = async () => null;
      prescriptionDocumentRepository.listUnlinkedByPatientSince = async () => [];
    }, async () => {
      const linked = await tryAutoLinkSingleRecentUpload({
        patientId: PATIENT_ID,
        prescriptionId: RX_ID,
        actorUserId: ACTOR_ID,
      });
      assertEquals(linked, false);
    });

    await withLinkRepoMocks(({ prescriptionDocumentRepository }) => {
      prescriptionDocumentRepository.findByPrescriptionId = async () => null;
      prescriptionDocumentRepository.listUnlinkedByPatientSince = async () => [
        fakeDocument({ id: "doc-a" }),
        fakeDocument({ id: "doc-b" }),
      ];
    }, async () => {
      const linked = await tryAutoLinkSingleRecentUpload({
        patientId: PATIENT_ID,
        prescriptionId: RX_ID,
        actorUserId: ACTOR_ID,
      });
      assertEquals(linked, false);
    });
  },
});
