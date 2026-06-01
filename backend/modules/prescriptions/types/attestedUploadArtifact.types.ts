import type { PrescriptionTrustProviderId } from "../trust/types/prescriptionTrustProvider.types.ts";

export type AttestedUploadContentSource =
  | "linked_e_prescription"
  | "ocr_hints_only"
  | "attestation_metadata_only";

export type AttestedUploadArtifactStatus = "active" | "superseded" | "revoked";

export type AttestedUploadProfessionalIdType =
  | "RPPS"
  | "LU_PROFESSIONAL_ID"
  | "OTHER";

export type AttestedUploadSnapshotV1 = {
  schemaVersion: 1;
  documentId: string;
  attestationId: string;
  attestedAt: string;
  patient: { displayName: string | null };
  prescriber: {
    displayName: string | null;
    email: string;
    professionalId: string | null;
    professionalIdType: AttestedUploadProfessionalIdType | null;
  };
  trust: {
    provider: PrescriptionTrustProviderId;
    signingLevel:
      | "email_confirmation"
      | "qualified_sandbox"
      | "qualified_production";
    providerVerificationId: string | null;
    providerSignedAt: string | null;
  };
  originalDocument: {
    sha256: string;
    mimeType: string;
  };
  clinical?: {
    prescriptionId: string;
    signedSnapshotId: string;
    items: Array<{
      medicationDisplay: string;
      dosageSummary: string | null;
      quantity: string | null;
    }>;
    jurisdiction: string;
    signedAt: string;
  };
  documentVerification: {
    uploadReference: string;
    verificationReference: string;
    verificationPath: string;
    qrPayloadVersion: number;
    barcodePayloadVersion: number;
    prescriptionBarcodePayload: string | null;
    professionalIdBarcodePayload: string | null;
  };
};

export type PrescriptionDocumentAttestedArtifactRow = {
  id: string;
  prescriptionDocumentId: string;
  attestationId: string;
  contentSource: AttestedUploadContentSource;
  snapshotJson: AttestedUploadSnapshotV1;
  snapshotHash: string;
  verificationReference: string;
  verificationPath: string;
  renderedPdfR2Key: string | null;
  status: AttestedUploadArtifactStatus;
  createdAt: string;
};

/** Public-safe verify response — no clinical snapshot payload. */
export type PublicAttestedUploadVerificationResult = {
  valid: boolean;
  verificationReference: string;
  attestedAt: string | null;
  uploadReference: string;
  snapshotHashPrefix: string | null;
  trustProvider: string | null;
  signingLevel: string | null;
  contentSource: AttestedUploadContentSource | null;
  linkedPrescriptionId: string | null;
};

export type AttestedUploadArtifactAuthorizedView = {
  artifact: {
    id: string;
    prescriptionDocumentId: string;
    attestationId: string;
    contentSource: AttestedUploadContentSource;
    status: AttestedUploadArtifactStatus;
    snapshotHash: string;
    verificationReference: string;
    verificationPath: string;
    snapshot: AttestedUploadSnapshotV1;
    createdAt: string;
  };
  verificationUrl: string;
  qrPayload: string;
  /** Presigned GET when server PDF (H5) was stored in R2. */
  pdfDownloadUrl: string | null;
};
