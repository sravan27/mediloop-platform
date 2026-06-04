/**
 * Pharmacy-scoped read + acknowledge for patient-uploaded prescription trust.
 * Informational only — does not auto-approve dispensing.
 */
import {
  clientIpForAudit,
  recordAuditEvent,
} from "../../auth/services/auditEventService.ts";
import { prescriptionDoctorAttestationRepository } from "../repositories/prescriptionDoctorAttestationRepository.ts";
import { prescriptionDocumentRepository } from "../repositories/prescriptionDocumentRepository.ts";
import { prescriptionOcrRepository } from "../repositories/prescriptionOcrRepository.ts";
import { PharmacyInboxRepository } from "../repositories/pharmacyInboxRepository.ts";
import type {
  PharmacyInboxItem,
  PreparationUploadedDocumentTrust,
} from "../types/pharmacy.ts";
import {
  PrescriptionTrustStatus,
  type PrescriptionDocumentRow,
} from "../types/prescriptionTrust.types.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const PHARMACY_ROLES: ReadonlySet<string> = new Set([
  "pharmacist",
  "pharmacy_owner",
]);

const TRUST_READ_STATUSES: ReadonlySet<string> = new Set([
  "received",
  "accepted",
  "preparing",
  "ready",
]);

const TRUST_ACK_STATUSES: ReadonlySet<string> = new Set([
  "received",
  "accepted",
  "preparing",
  "ready",
]);

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v.trim());
}

export class PrescriptionDocumentPharmacyService {
  constructor(
    private readonly inboxRepo: PharmacyInboxRepository =
      new PharmacyInboxRepository(),
    private readonly auditFn: typeof recordAuditEvent = recordAuditEvent,
  ) {}

  async getTrustForInbox(
    actor: PrescriptionActor,
    inboxId: string,
  ): Promise<PreparationUploadedDocumentTrust | null> {
    const inbox = await this.loadInboxForActor(actor, inboxId);
    if (!TRUST_READ_STATUSES.has(inbox.status)) {
      throw PrescriptionServiceError.conflict(
        "invalid_inbox_status",
        `Uploaded document trust is not available while inbox status is "${inbox.status}".`,
        { currentStatus: inbox.status },
      );
    }
    return await this.buildTrustSummary(inbox);
  }

  async acknowledgePharmacyReview(
    actor: PrescriptionActor,
    inboxId: string,
  ): Promise<PreparationUploadedDocumentTrust> {
    const inbox = await this.loadInboxForActor(actor, inboxId);
    if (!TRUST_ACK_STATUSES.has(inbox.status)) {
      throw PrescriptionServiceError.conflict(
        "invalid_inbox_status",
        `Pharmacy review can only be recorded while the inbox row is open for review (received, accepted, preparing, or ready).`,
        { currentStatus: inbox.status },
      );
    }

    const resolved = await this.resolveDocument(inbox);
    if (!resolved) {
      throw PrescriptionServiceError.notFound(
        "uploaded_document_not_found",
        "No patient-uploaded prescription document is linked to this inbox row.",
      );
    }

    const { document } = resolved;
    const existing = await this.buildTrustSummary(inbox);
    if (!existing) {
      throw PrescriptionServiceError.notFound(
        "uploaded_document_not_found",
        "No patient-uploaded prescription document is linked to this inbox row.",
      );
    }

    if (existing.pharmacyReviewed) {
      return existing;
    }

    await prescriptionDocumentRepository.updateTrustStatus(
      document.id,
      PrescriptionTrustStatus.PHARMACY_VERIFIED,
    );

    await prescriptionDocumentRepository.insertTrustEvent({
      prescriptionDocumentId: document.id,
      eventType: "PRESCRIPTION_PHARMACY_REVIEWED",
      actorType: "pharmacist",
      actorId: actor.userId,
      metadata: {
        inboxId: inbox.id,
        pharmacyTenantId: actor.tenantId,
        membershipId: actor.membershipId,
      },
    });

    await this.auditFn({
      userId: actor.userId,
      action: "PRESCRIPTION_PHARMACY_REVIEWED",
      resourceType: "prescription_document",
      resourceId: document.id,
      targetPatientId: document.patientId,
      outcome: "success",
      ipAddress: clientIpForAudit(actor.ipAddress ?? null),
      userAgent: actor.userAgent ?? null,
      metadata: {
        inboxId: inbox.id,
        pharmacyTenantId: actor.tenantId,
        trustStatus: PrescriptionTrustStatus.PHARMACY_VERIFIED,
      },
    });

    const refreshed = await this.buildTrustSummary(inbox);
    if (!refreshed) {
      return {
        ...existing,
        trustStatus: PrescriptionTrustStatus.PHARMACY_VERIFIED,
        pharmacyReviewed: true,
      };
    }
    return refreshed;
  }

  async buildTrustSummaryForInbox(
    inbox: PharmacyInboxItem,
  ): Promise<PreparationUploadedDocumentTrust | null> {
    return await this.buildTrustSummary(inbox);
  }

  private async buildTrustSummary(
    inbox: PharmacyInboxItem,
  ): Promise<PreparationUploadedDocumentTrust | null> {
    try {
      const resolved = await this.resolveDocument(inbox);
      if (!resolved) return null;

      const { document: resolvedDocument, linkSource } = resolved;
      if (!inbox.patientId || resolvedDocument.patientId !== inbox.patientId) {
        return null;
      }

      const document = (await prescriptionDocumentRepository.getById(
        resolvedDocument.id,
      )) ?? resolvedDocument;

      const [ocrResult, doctorAttestation, events] = await Promise.all([
        prescriptionOcrRepository.getOcrResultByDocumentId(document.id),
        prescriptionDoctorAttestationRepository.getLatestByDocumentId(document.id),
        prescriptionDocumentRepository.listTrustEvents(document.id),
      ]);

      const pharmacyReviewed =
        document.trustStatus === PrescriptionTrustStatus.PHARMACY_VERIFIED ||
        events.some((event) => event.eventType === "PRESCRIPTION_PHARMACY_REVIEWED");

      return mapTrustSummary({
        document,
        linkSource,
        pharmacyReviewed,
        ocrResult,
        doctorAttestation,
      });
    } catch {
      return null;
    }
  }

  private async resolveDocument(
    inbox: PharmacyInboxItem,
  ): Promise<{
    document: PrescriptionDocumentRow;
    linkSource: "prescription" | "patient_latest";
  } | null> {
    try {
      if (inbox.prescriptionId) {
        const byPrescription = await prescriptionDocumentRepository
          .findByPrescriptionId(inbox.prescriptionId);
        if (byPrescription) {
          return { document: byPrescription, linkSource: "prescription" };
        }
      }

      if (inbox.patientId) {
        const latest = await prescriptionDocumentRepository.findLatestByPatientId(
          inbox.patientId,
        );
        if (latest) {
          return { document: latest, linkSource: "patient_latest" };
        }
      }

      return null;
    } catch {
      return null;
    }
  }

  private async loadInboxForActor(
    actor: PrescriptionActor,
    inboxId: string,
  ): Promise<PharmacyInboxItem> {
    this.requirePharmacyActor(actor);

    if (!isUuid(inboxId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_inbox_id",
        "Inbox id must be a UUID.",
      );
    }

    const inbox = await this.inboxRepo.findById(inboxId);
    if (!inbox || inbox.pharmacyTenantId !== actor.tenantId) {
      throw PrescriptionServiceError.notFound(
        "inbox_not_found",
        "Pharmacy inbox row does not exist.",
      );
    }
    return inbox;
  }

  private requirePharmacyActor(actor: PrescriptionActor): void {
    if (!actor?.userId || !actor.role) {
      throw PrescriptionServiceError.unauthorized(
        "missing_actor",
        "Authenticated user is required.",
      );
    }
    if (!actor.tenantId) {
      throw PrescriptionServiceError.forbidden(
        "missing_active_context",
        "Active pharmacy tenant context is required.",
      );
    }
    if (!PHARMACY_ROLES.has(actor.role.toLowerCase())) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_access_pharmacy_inbox",
        "Only pharmacy roles may access pharmacy inboxes.",
        { role: actor.role },
      );
    }
  }
}

function mapTrustSummary(input: {
  document: PrescriptionDocumentRow;
  linkSource: "prescription" | "patient_latest";
  pharmacyReviewed: boolean;
  ocrResult: Awaited<
    ReturnType<typeof prescriptionOcrRepository.getOcrResultByDocumentId>
  >;
  doctorAttestation: Awaited<
    ReturnType<typeof prescriptionDoctorAttestationRepository.getLatestByDocumentId>
  >;
}): PreparationUploadedDocumentTrust {
  const { document, linkSource, pharmacyReviewed, ocrResult, doctorAttestation } =
    input;

  return {
    documentId: document.id,
    linkSource,
    trustStatus: document.trustStatus,
    ocrStatus: document.ocrStatus,
    mimeType: document.mimeType,
    uploadedAt: document.createdAt,
    originalFileUrl: document.originalFileUrl,
    pharmacyReviewed,
    doctorAttestation: doctorAttestation
      ? {
        status: doctorAttestation.status,
        attestedAt: doctorAttestation.attestedAt,
        declinedAt: doctorAttestation.declinedAt,
      }
      : null,
    ocrExtract: ocrResult?.extractedDoctorName
      ? { doctorName: ocrResult.extractedDoctorName }
      : null,
  };
}

export const prescriptionDocumentPharmacyService =
  new PrescriptionDocumentPharmacyService();
