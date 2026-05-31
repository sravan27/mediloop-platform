/**
 * Unit tests for pharmacy-scoped uploaded prescription trust reads.
 */
import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PrescriptionDocumentPharmacyService } from "../../../backend/modules/prescriptions/services/prescriptionDocumentPharmacyService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type { PharmacyInboxItem } from "../../../backend/modules/prescriptions/types/pharmacy.ts";
import {
  PrescriptionTrustStatus,
  type PrescriptionDocumentRow,
} from "../../../backend/modules/prescriptions/types/prescriptionTrust.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const INBOX_ID = "99999999-9999-4999-8999-999999999999";
const RX_ID = "11111111-1111-4111-8111-111111111111";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const DOC_ID = "33333333-3333-4333-8333-333333333333";
const PHARMACY_TENANT = "66666666-6666-4666-8666-666666666666";
const OTHER_PHARMACY = "77777777-7777-4777-8777-777777777777";

const actor: PrescriptionActor = {
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  role: "pharmacist",
  tenantId: PHARMACY_TENANT,
  membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
};

function fakeInbox(
  overrides: Partial<PharmacyInboxItem> = {},
): PharmacyInboxItem {
  return {
    id: INBOX_ID,
    prescriptionId: RX_ID,
    pharmacyTenantId: PHARMACY_TENANT,
    sentByUserId: PATIENT_ID,
    routedByMembershipId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    patientId: PATIENT_ID,
    status: "preparing",
    createdAt: "2026-05-13T00:00:00.000Z",
    viewedAt: null,
    acceptedAt: "2026-05-13T00:10:00.000Z",
    acceptedByMembershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    rejectedAt: null,
    rejectedByMembershipId: null,
    rejectionReason: null,
    preparationStartedAt: "2026-05-13T00:20:00.000Z",
    preparationStartedByMembershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    refillRequestId: null,
    inboxSource: "patient_routing",
    shortageTransferRequestId: null,
    updatedAt: "2026-05-13T00:20:00.000Z",
    ...overrides,
  };
}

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

async function withDocumentRepoMocks<T>(
  setup: (repos: {
    prescriptionDocumentRepository: typeof import("../../../backend/modules/prescriptions/repositories/prescriptionDocumentRepository.ts")["prescriptionDocumentRepository"];
    prescriptionOcrRepository: typeof import("../../../backend/modules/prescriptions/repositories/prescriptionOcrRepository.ts")["prescriptionOcrRepository"];
    prescriptionDoctorAttestationRepository: typeof import("../../../backend/modules/prescriptions/repositories/prescriptionDoctorAttestationRepository.ts")["prescriptionDoctorAttestationRepository"];
  }) => void,
  fn: () => Promise<T>,
): Promise<T> {
  const { prescriptionDocumentRepository } = await import(
    "../../../backend/modules/prescriptions/repositories/prescriptionDocumentRepository.ts"
  );
  const { prescriptionOcrRepository } = await import(
    "../../../backend/modules/prescriptions/repositories/prescriptionOcrRepository.ts"
  );
  const { prescriptionDoctorAttestationRepository } = await import(
    "../../../backend/modules/prescriptions/repositories/prescriptionDoctorAttestationRepository.ts"
  );

  const originals = {
    findLatest: prescriptionDocumentRepository.findLatestByPatientId,
    findByRx: prescriptionDocumentRepository.findByPrescriptionId,
    getById: prescriptionDocumentRepository.getById,
    updateTrust: prescriptionDocumentRepository.updateTrustStatus,
    insertEvent: prescriptionDocumentRepository.insertTrustEvent,
    listEvents: prescriptionDocumentRepository.listTrustEvents,
    ocr: prescriptionOcrRepository.getOcrResultByDocumentId,
    attestation: prescriptionDoctorAttestationRepository.getLatestByDocumentId,
  };

  setup({
    prescriptionDocumentRepository,
    prescriptionOcrRepository,
    prescriptionDoctorAttestationRepository,
  });

  try {
    return await fn();
  } finally {
    prescriptionDocumentRepository.findLatestByPatientId = originals.findLatest;
    prescriptionDocumentRepository.findByPrescriptionId = originals.findByRx;
    prescriptionDocumentRepository.getById = originals.getById;
    prescriptionDocumentRepository.updateTrustStatus = originals.updateTrust;
    prescriptionDocumentRepository.insertTrustEvent = originals.insertEvent;
    prescriptionDocumentRepository.listTrustEvents = originals.listEvents;
    prescriptionOcrRepository.getOcrResultByDocumentId = originals.ocr;
    prescriptionDoctorAttestationRepository.getLatestByDocumentId =
      originals.attestation;
  }
}

Deno.test({
  name: "getTrustForInbox — returns null when patient has no uploads",
  ...testOpts,
  fn: async () => {
    await withDocumentRepoMocks(({ prescriptionDocumentRepository }) => {
      prescriptionDocumentRepository.findByPrescriptionId = async () => null;
      prescriptionDocumentRepository.findLatestByPatientId = async () => null;
    }, async () => {
      const inboxRepo = { findById: async () => fakeInbox() };
      const service = new PrescriptionDocumentPharmacyService(
        inboxRepo as never,
      );
      const trust = await service.getTrustForInbox(actor, INBOX_ID);
      assertEquals(trust, null);
    });
  },
});

Deno.test({
  name: "getTrustForInbox — 404 for cross-pharmacy inbox",
  ...testOpts,
  fn: async () => {
    const inboxRepo = {
      findById: async () => fakeInbox({ pharmacyTenantId: OTHER_PHARMACY }),
    };
    const service = new PrescriptionDocumentPharmacyService(
      inboxRepo as never,
    );
    await assertRejects(
      () => service.getTrustForInbox(actor, INBOX_ID),
      PrescriptionServiceError,
      "Pharmacy inbox row does not exist.",
    );
  },
});

Deno.test({
  name: "acknowledgePharmacyReview — records PHARMACY_VERIFIED trust event",
  ...testOpts,
  fn: async () => {
    let updatedStatus: string | null = null;
    let insertedEventType: string | null = null;
    let trustStatus = PrescriptionTrustStatus.INTEGRITY_PROTECTED;

    await withDocumentRepoMocks((repos) => {
        const doc = fakeDocument();
        repos.prescriptionDocumentRepository.findLatestByPatientId = async () =>
          doc;
        repos.prescriptionDocumentRepository.findByPrescriptionId = async () =>
          null;
        repos.prescriptionDocumentRepository.getById = async () => ({
          ...doc,
          trustStatus,
        });
        repos.prescriptionDocumentRepository.updateTrustStatus = async (
          _id,
          status,
        ) => {
          updatedStatus = status;
          trustStatus = status;
        };
        repos.prescriptionDocumentRepository.insertTrustEvent = async (
          input,
        ) => {
          insertedEventType = input.eventType;
          return {
            id: "evt-1",
            prescriptionDocumentId: DOC_ID,
            eventType: input.eventType,
            actorType: input.actorType,
            actorId: input.actorId ?? null,
            actorEmail: null,
            provider: null,
            metadata: input.metadata ?? null,
            createdAt: "2026-05-13T01:00:00.000Z",
          };
        };
        repos.prescriptionDocumentRepository.listTrustEvents = async () => [];
        repos.prescriptionOcrRepository.getOcrResultByDocumentId = async () =>
          null;
        repos.prescriptionDoctorAttestationRepository.getLatestByDocumentId =
          async () => null;
      }, async () => {
        const inboxRepo = {
          findById: async () => fakeInbox({ status: "accepted" }),
        };
        const service = new PrescriptionDocumentPharmacyService(
          inboxRepo as never,
          async () => {},
        );
        const trust = await service.acknowledgePharmacyReview(actor, INBOX_ID);
        assertEquals(updatedStatus, PrescriptionTrustStatus.PHARMACY_VERIFIED);
        assertEquals(insertedEventType, "PRESCRIPTION_PHARMACY_REVIEWED");
        assertEquals(trust.pharmacyReviewed, true);
        assertEquals(trust.linkSource, "patient_latest");
      });
  },
});

Deno.test({
  name: "acknowledgePharmacyReview — allowed while inbox status is received",
  ...testOpts,
  fn: async () => {
    let updatedStatus: string | null = null;

    await withDocumentRepoMocks((repos) => {
      const doc = fakeDocument();
      repos.prescriptionDocumentRepository.findByPrescriptionId = async () =>
        doc;
      repos.prescriptionDocumentRepository.findLatestByPatientId = async () =>
        null;
      repos.prescriptionDocumentRepository.getById = async () => doc;
      repos.prescriptionDocumentRepository.updateTrustStatus = async (
        _id,
        status,
      ) => {
        updatedStatus = status;
      };
      repos.prescriptionDocumentRepository.insertTrustEvent = async (
        input,
      ) => ({
        id: "evt-received",
        prescriptionDocumentId: DOC_ID,
        eventType: input.eventType,
        actorType: input.actorType,
        actorId: input.actorId ?? null,
        actorEmail: null,
        provider: null,
        metadata: input.metadata ?? null,
        createdAt: "2026-05-13T01:00:00.000Z",
      });
      repos.prescriptionDocumentRepository.listTrustEvents = async () => [];
      repos.prescriptionOcrRepository.getOcrResultByDocumentId = async () =>
        null;
      repos.prescriptionDoctorAttestationRepository.getLatestByDocumentId =
        async () => null;
    }, async () => {
      const inboxRepo = {
        findById: async () => fakeInbox({ status: "received" }),
      };
      const service = new PrescriptionDocumentPharmacyService(
        inboxRepo as never,
        async () => {},
      );
      await service.acknowledgePharmacyReview(actor, INBOX_ID);
      assertEquals(updatedStatus, PrescriptionTrustStatus.PHARMACY_VERIFIED);
    });
  },
});
