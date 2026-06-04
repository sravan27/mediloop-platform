/**
 * Links patient-uploaded documents to signed e-prescriptions.
 */
import {
  clientIpForAudit,
  recordAuditEvent,
} from "../../auth/services/auditEventService.ts";
import { prescriptionDocumentRepository } from "../repositories/prescriptionDocumentRepository.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import {
  type PrescriptionDocumentRow,
} from "../types/prescriptionTrust.types.ts";
import { PrescriptionUploadServiceError } from "./prescriptionUploadService.ts";

const LINKABLE_PRESCRIPTION_STATUSES = new Set([
  "signed",
  "sent_to_pharmacy",
  "active",
]);

const AUTO_LINK_WINDOW_DAYS = 14;

export type LinkedPrescriptionSummary = {
  id: string;
  status: string;
  signedAt: string | null;
};

export async function loadLinkedPrescriptionSummary(
  prescriptionId: string | null,
  patientId: string,
  prescriptionRepo: PrescriptionRepository = new PrescriptionRepository(),
): Promise<LinkedPrescriptionSummary | null> {
  if (!prescriptionId) return null;
  const rx = await prescriptionRepo.findById(prescriptionId);
  if (!rx || rx.patientId !== patientId) return null;
  return {
    id: rx.id,
    status: rx.status,
    signedAt: rx.signedAt,
  };
}

export async function linkDocumentToPrescription(input: {
  documentId: string;
  patientId: string;
  prescriptionId: string;
  actorUserId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  prescriptionRepo?: PrescriptionRepository;
}): Promise<{
  document: PrescriptionDocumentRow;
  linkedPrescription: LinkedPrescriptionSummary;
}> {
  const prescriptionRepo = input.prescriptionRepo ?? new PrescriptionRepository();

  const document = await prescriptionDocumentRepository.getByIdForPatient(
    input.documentId,
    input.patientId,
  );
  if (!document) {
    throw new PrescriptionUploadServiceError(
      "Document not found",
      404,
      "document_not_found",
    );
  }

  if (
    document.prescriptionId &&
    document.prescriptionId !== input.prescriptionId
  ) {
    throw new PrescriptionUploadServiceError(
      "This upload is already linked to another prescription",
      409,
      "document_already_linked",
    );
  }

  const rx = await prescriptionRepo.findById(input.prescriptionId);
  if (!rx) {
    throw new PrescriptionUploadServiceError(
      "Prescription not found",
      404,
      "prescription_not_found",
    );
  }
  if (rx.patientId !== input.patientId) {
    throw new PrescriptionUploadServiceError(
      "You can only link uploads to your own prescriptions",
      403,
      "not_patient_of_prescription",
    );
  }
  if (!LINKABLE_PRESCRIPTION_STATUSES.has(rx.status)) {
    throw new PrescriptionUploadServiceError(
      "Only signed or active prescriptions can be linked to an upload",
      409,
      "prescription_not_linkable",
    );
  }

  const existingForRx = await prescriptionDocumentRepository.findByPrescriptionId(
    input.prescriptionId,
  );
  if (existingForRx && existingForRx.id !== document.id) {
    throw new PrescriptionUploadServiceError(
      "This prescription already has a linked upload",
      409,
      "prescription_already_has_upload",
    );
  }

  if (document.prescriptionId === input.prescriptionId) {
    return {
      document,
      linkedPrescription: {
        id: rx.id,
        status: rx.status,
        signedAt: rx.signedAt,
      },
    };
  }

  const updated = await prescriptionDocumentRepository.linkToPrescription(
    document.id,
    input.prescriptionId,
  );
  if (!updated) {
    throw new PrescriptionUploadServiceError(
      "Could not link upload to prescription",
      409,
      "link_failed",
    );
  }

  await prescriptionDocumentRepository.insertTrustEvent({
    prescriptionDocumentId: document.id,
    eventType: "PRESCRIPTION_DOCUMENT_LINKED",
    actorType: "patient",
    actorId: input.actorUserId,
    metadata: {
      prescriptionId: input.prescriptionId,
      prescriptionStatus: rx.status,
    },
  });

  await recordAuditEvent({
    userId: input.actorUserId,
    action: "PRESCRIPTION_DOCUMENT_LINKED",
    resourceType: "prescription_document",
    resourceId: document.id,
    targetPatientId: input.patientId,
    outcome: "success",
    ipAddress: clientIpForAudit(input.ipAddress ?? null),
    userAgent: input.userAgent ?? null,
    metadata: {
      prescriptionId: input.prescriptionId,
    },
  });

  return {
    document: updated,
    linkedPrescription: {
      id: rx.id,
      status: rx.status,
      signedAt: rx.signedAt,
    },
  };
}

/**
 * When the patient routes an e-prescription, auto-link if they have
 * exactly one recent unlinked upload — avoids ambiguous matches.
 */
export async function tryAutoLinkSingleRecentUpload(input: {
  patientId: string;
  prescriptionId: string;
  actorUserId: string;
  prescriptionRepo?: PrescriptionRepository;
}): Promise<boolean> {
  try {
    const existing = await prescriptionDocumentRepository.findByPrescriptionId(
      input.prescriptionId,
    );
    if (existing) return false;

    const candidates = await prescriptionDocumentRepository
      .listUnlinkedByPatientSince(
        input.patientId,
        AUTO_LINK_WINDOW_DAYS,
      );
    if (candidates.length !== 1) return false;

    await linkDocumentToPrescription({
      documentId: candidates[0].id,
      patientId: input.patientId,
      prescriptionId: input.prescriptionId,
      actorUserId: input.actorUserId,
      prescriptionRepo: input.prescriptionRepo,
    });
    return true;
  } catch {
    // Best-effort after routing; missing tables in CI/partial schemas must not fail the route.
    return false;
  }
}
