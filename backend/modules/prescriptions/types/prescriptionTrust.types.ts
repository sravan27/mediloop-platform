export enum PrescriptionTrustStatus {
  PATIENT_UPLOADED = "PATIENT_UPLOADED",
  OCR_PROCESSED = "OCR_PROCESSED",
  INTEGRITY_PROTECTED = "INTEGRITY_PROTECTED",
  DOCTOR_ATTESTATION_REQUESTED = "DOCTOR_ATTESTATION_REQUESTED",
  DOCTOR_ATTESTED = "DOCTOR_ATTESTED",
  PHARMACY_VERIFIED = "PHARMACY_VERIFIED",
  REJECTED = "REJECTED",
  EXPIRED = "EXPIRED",
}

export enum PrescriptionOcrStatus {
  PENDING = "PENDING",
  PROCESSING = "PROCESSING",
  COMPLETED = "COMPLETED",
  FAILED = "FAILED",
  SKIPPED = "SKIPPED",
}

export enum PrescriptionDoctorLookupSource {
  OCR_EXTRACTED = "ocr_extracted",
  PATIENT_PROVIDED = "patient_provided",
  DIRECTORY_MATCH = "directory_match",
}

export enum PrescriptionDoctorMatchStatus {
  PENDING = "PENDING",
  FOUND = "FOUND",
  NOT_FOUND = "NOT_FOUND",
  AMBIGUOUS = "AMBIGUOUS",
  CONFIRMED = "CONFIRMED",
}

export enum PrescriptionDoctorAttestationStatus {
  PENDING = "pending",
  OPENED = "opened",
  ATTESTED = "attested",
  DECLINED = "declined",
  EXPIRED = "expired",
  REVOKED = "revoked",
}

export type PrescriptionDocumentRow = {
  id: string;
  prescriptionId: string | null;
  patientId: string;
  uploadedByUserId: string;
  originalFileUrl: string;
  originalFileKey: string;
  originalFileHash: string;
  mimeType: string;
  fileSize: number;
  uploadSource: string;
  trustStatus: PrescriptionTrustStatus;
  ocrStatus: PrescriptionOcrStatus | string;
  createdAt: string;
  updatedAt: string;
};

export type PrescriptionTrustEventRow = {
  id: string;
  prescriptionDocumentId: string;
  eventType: string;
  actorType: string;
  actorId: string | null;
  actorEmail: string | null;
  provider: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
};

export type PrescriptionOcrResultRow = {
  id: string;
  prescriptionDocumentId: string;
  provider: string;
  status: string;
  rawText: string | null;
  extractedDoctorName: string | null;
  extractedDoctorEmail: string | null;
  extractedRpps: string | null;
  extractedPatientName: string | null;
  confidence: Record<string, unknown> | null;
  errorMessage: string | null;
  processedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PrescriptionDoctorEmailLookupRow = {
  id: string;
  prescriptionDocumentId: string;
  ocrResultId: string | null;
  lookupSource: string;
  inputEmail: string;
  inputName: string | null;
  matchedDoctorId: string | null;
  matchedDoctorName: string | null;
  matchedDoctorEmail: string | null;
  matchStatus: string;
  confirmedByPatientAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PrescriptionDoctorAttestationRow = {
  id: string;
  prescriptionDocumentId: string;
  doctorEmailLookupId: string | null;
  doctorEmail: string;
  matchedDoctorId: string | null;
  token: string;
  status: string;
  provider: string;
  requestedByPatientId: string;
  requestedAt: string;
  expiresAt: string;
  openedAt: string | null;
  attestedAt: string | null;
  declinedAt: string | null;
  externalSessionId: string | null;
  externalReference: string | null;
  attestationMetadata: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
};
