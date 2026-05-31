import {
  buildPrescriptionDocumentObjectKey,
  r2IsConfigured,
  r2PresignedPutUrl,
  r2UrlForKey,
} from "../../../shared/services/r2StorageService.ts";
import {
  clientIpForAudit,
  recordAuditEvent,
} from "../../auth/services/auditEventService.ts";
import { prescriptionDocumentRepository } from "../repositories/prescriptionDocumentRepository.ts";
import { prescriptionOcrRepository } from "../repositories/prescriptionOcrRepository.ts";
import { prescriptionDoctorAttestationRepository } from "../repositories/prescriptionDoctorAttestationRepository.ts";
import { PrescriptionTrustStatus } from "../types/prescriptionTrust.types.ts";
import {
  linkDocumentToPrescription,
  loadLinkedPrescriptionSummary,
} from "./prescriptionDocumentLinkService.ts";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MiB
const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "application/pdf",
]);

const SHA256_RE = /^[a-f0-9]{64}$/i;

function extFromContentType(ct: string): string {
  const t = ct.split(";")[0].trim().toLowerCase();
  if (t === "image/png") return "png";
  if (t === "image/jpeg" || t === "image/jpg") return "jpg";
  if (t === "image/webp") return "webp";
  if (t === "application/pdf") return "pdf";
  return "bin";
}

export class PrescriptionUploadServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "PrescriptionUploadServiceError";
  }
}

export const prescriptionUploadService = {
  assertStorageReady(): void {
    if (!r2IsConfigured()) {
      throw new PrescriptionUploadServiceError(
        "File storage is not configured",
        503,
        "storage_not_configured",
      );
    }
  },

  assertAllowedContentType(contentType: string): void {
    const ct = contentType.split(";")[0].trim().toLowerCase();
    if (!ALLOWED_TYPES.has(ct)) {
      throw new PrescriptionUploadServiceError(
        "Unsupported file type. Use JPEG, PNG, WebP, or PDF.",
        400,
        "unsupported_content_type",
      );
    }
  },

  async createPresign(input: {
    patientId: string;
    contentType: string;
  }): Promise<{
    documentId: string;
    putUrl: string;
    key: string;
    contentType: string;
    maxBytes: number;
  }> {
    this.assertStorageReady();
    this.assertAllowedContentType(input.contentType);
    const documentId = crypto.randomUUID();
    const ext = extFromContentType(input.contentType);
    const key = buildPrescriptionDocumentObjectKey(
      input.patientId,
      documentId,
      ext,
    );
    const putUrl = await r2PresignedPutUrl(key, input.contentType, 600);
    return {
      documentId,
      putUrl,
      key,
      contentType: input.contentType.split(";")[0].trim().toLowerCase(),
      maxBytes: MAX_BYTES,
    };
  },

  async completeUpload(input: {
    patientId: string;
    uploadedByUserId: string;
    documentId: string;
    key: string;
    contentType: string;
    fileSize: number;
    fileHash: string;
    uploadSource?: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  }) {
    this.assertStorageReady();
    this.assertAllowedContentType(input.contentType);

    if (!SHA256_RE.test(input.fileHash.trim())) {
      throw new PrescriptionUploadServiceError(
        "Invalid document hash",
        400,
        "invalid_hash",
      );
    }
    if (
      !Number.isFinite(input.fileSize) ||
      input.fileSize <= 0 ||
      input.fileSize > MAX_BYTES
    ) {
      throw new PrescriptionUploadServiceError(
        "Invalid file size",
        400,
        "invalid_file_size",
      );
    }

    const expectedKey = buildPrescriptionDocumentObjectKey(
      input.patientId,
      input.documentId,
      extFromContentType(input.contentType),
    );
    if (input.key !== expectedKey) {
      throw new PrescriptionUploadServiceError(
        "Storage key does not match document",
        400,
        "invalid_storage_key",
      );
    }

    const originalFileUrl = await r2UrlForKey(input.key);
    if (!originalFileUrl) {
      throw new PrescriptionUploadServiceError(
        "File storage is not configured",
        503,
        "storage_not_configured",
      );
    }
    const document = await prescriptionDocumentRepository.insertDocument({
      id: input.documentId,
      patientId: input.patientId,
      uploadedByUserId: input.uploadedByUserId,
      originalFileUrl,
      originalFileKey: input.key,
      originalFileHash: input.fileHash.toLowerCase(),
      mimeType: input.contentType.split(";")[0].trim().toLowerCase(),
      fileSize: Math.trunc(input.fileSize),
      uploadSource: input.uploadSource ?? "patient_dashboard",
      trustStatus: PrescriptionTrustStatus.PATIENT_UPLOADED,
    });

    await prescriptionDocumentRepository.insertIntegrityProof({
      prescriptionDocumentId: document.id,
      documentHash: document.originalFileHash,
    });

    await prescriptionDocumentRepository.updateTrustStatus(
      document.id,
      PrescriptionTrustStatus.INTEGRITY_PROTECTED,
    );

    await prescriptionDocumentRepository.insertTrustEvent({
      prescriptionDocumentId: document.id,
      eventType: "PRESCRIPTION_DOCUMENT_UPLOADED",
      actorType: "patient",
      actorId: input.uploadedByUserId,
      metadata: {
        mimeType: document.mimeType,
        fileSize: document.fileSize,
        uploadSource: document.uploadSource,
      },
    });

    await prescriptionDocumentRepository.insertTrustEvent({
      prescriptionDocumentId: document.id,
      eventType: "PRESCRIPTION_DOCUMENT_HASHED",
      actorType: "system",
      metadata: { hashAlgorithm: "SHA-256" },
    });

    await recordAuditEvent({
      userId: input.uploadedByUserId,
      action: "PRESCRIPTION_DOCUMENT_UPLOADED",
      resourceType: "prescription_document",
      resourceId: document.id,
      targetPatientId: input.patientId,
      outcome: "success",
      ipAddress: clientIpForAudit(input.ipAddress ?? null),
      userAgent: input.userAgent ?? null,
      metadata: { trustStatus: PrescriptionTrustStatus.INTEGRITY_PROTECTED },
    });

    const { prescriptionDocumentOcrService } = await import(
      "./prescriptionDocumentOcrService.ts"
    );
    prescriptionDocumentOcrService.scheduleProcessing(document.id);

    return {
      ...document,
      trustStatus: PrescriptionTrustStatus.INTEGRITY_PROTECTED,
    };
  },

  async listForPatient(patientId: string) {
    return await prescriptionDocumentRepository.listByPatient(patientId);
  },

  async getDetailForPatient(documentId: string, patientId: string) {
    const document = await prescriptionDocumentRepository.getByIdForPatient(
      documentId,
      patientId,
    );
    if (!document) {
      throw new PrescriptionUploadServiceError(
        "Document not found",
        404,
        "document_not_found",
      );
    }
    const events = await prescriptionDocumentRepository.listTrustEvents(
      documentId,
    );
    const ocrResult = await prescriptionOcrRepository.getOcrResultByDocumentId(
      documentId,
    );
    const doctorEmailLookup = await prescriptionOcrRepository
      .getLatestDoctorEmailLookup(documentId);
    const doctorAttestation = await prescriptionDoctorAttestationRepository
      .getLatestByDocumentId(documentId);
    const linkedPrescription = await loadLinkedPrescriptionSummary(
      document.prescriptionId,
      patientId,
    );
    return {
      document,
      events,
      ocrResult,
      doctorEmailLookup,
      doctorAttestation,
      linkedPrescription,
    };
  },

  async linkToPrescription(input: {
    documentId: string;
    patientId: string;
    prescriptionId: string;
    actorUserId: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  }) {
    return await linkDocumentToPrescription(input);
  },
};
