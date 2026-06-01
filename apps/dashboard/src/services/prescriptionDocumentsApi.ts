import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";

export type PrescriptionTrustStatus =
  | "PATIENT_UPLOADED"
  | "OCR_PROCESSED"
  | "INTEGRITY_PROTECTED"
  | "DOCTOR_ATTESTATION_REQUESTED"
  | "DOCTOR_ATTESTED"
  | "PHARMACY_VERIFIED"
  | "REJECTED"
  | "EXPIRED";

export interface ApiPrescriptionDocument {
  id: string;
  patientId: string;
  prescriptionId: string | null;
  uploadedByUserId: string;
  originalFileUrl: string;
  originalFileHash: string;
  mimeType: string;
  fileSize: number;
  uploadSource: string;
  trustStatus: PrescriptionTrustStatus;
  ocrStatus: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApiPrescriptionTrustEvent {
  id: string;
  eventType: string;
  actorType: string;
  actorId: string | null;
  actorEmail: string | null;
  provider: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface ApiPrescriptionOcrResult {
  id: string;
  provider: string;
  status: string;
  extractedDoctorName: string | null;
  extractedDoctorEmail: string | null;
  extractedRpps: string | null;
  extractedPatientName: string | null;
  confidence: Record<string, unknown> | null;
  errorMessage: string | null;
  processedAt: string | null;
  createdAt: string;
}

export interface ApiPrescriptionDoctorEmailLookup {
  id: string;
  lookupSource: string;
  inputEmail: string;
  inputName: string | null;
  matchedDoctorId: string | null;
  matchedDoctorName: string | null;
  matchedDoctorEmail: string | null;
  matchStatus: string;
  confirmedByPatientAt: string | null;
  createdAt: string;
}

export interface ApiPrescriptionDoctorAttestation {
  id: string;
  doctorEmail: string;
  status: string;
  provider: string;
  requestedAt: string;
  expiresAt: string;
  openedAt: string | null;
  attestedAt: string | null;
  declinedAt: string | null;
}

export class PrescriptionDocumentsApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "PrescriptionDocumentsApiError";
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...buildAuthHeaders(),
      ...(init?.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof body?.error === "string"
        ? body.error
        : `Request failed (${res.status})`;
    throw new PrescriptionDocumentsApiError(
      msg,
      res.status,
      typeof body?.code === "string" ? body.code : undefined,
    );
  }
  return body as T;
}

export async function listPrescriptionDocuments(): Promise<
  ApiPrescriptionDocument[]
> {
  const body = await fetchJson<{ items: ApiPrescriptionDocument[] }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/documents`,
    { method: "GET" },
  );
  return body.items ?? [];
}

export interface ApiLinkedPrescriptionSummary {
  id: string;
  status: string;
  signedAt: string | null;
}

export async function getPrescriptionDocument(
  documentId: string,
): Promise<{
  document: ApiPrescriptionDocument;
  ocrResult: ApiPrescriptionOcrResult | null;
  doctorEmailLookup: ApiPrescriptionDoctorEmailLookup | null;
  doctorAttestation: ApiPrescriptionDoctorAttestation | null;
  linkedPrescription: ApiLinkedPrescriptionSummary | null;
  events: ApiPrescriptionTrustEvent[];
}> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/prescriptions/documents/${
      encodeURIComponent(documentId)
    }`,
    { method: "GET" },
  );
}

export async function confirmPrescriptionDoctorEmail(
  documentId: string,
  input: { lookupId?: string; email?: string },
): Promise<{ doctorEmailLookup: ApiPrescriptionDoctorEmailLookup }> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/prescriptions/documents/${
      encodeURIComponent(documentId)
    }/doctor-email/confirm`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
}

export async function skipPrescriptionDoctorAttestation(
  documentId: string,
): Promise<{ ok: boolean }> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/prescriptions/documents/${
      encodeURIComponent(documentId)
    }/doctor-attestation/skip`,
    { method: "POST" },
  );
}

export async function presignPrescriptionDocumentUpload(contentType: string): Promise<{
  documentId: string;
  putUrl: string;
  key: string;
  contentType: string;
  maxBytes: number;
}> {
  const body = await fetchJson<{
    documentId: string;
    putUrl: string;
    key: string;
    contentType: string;
    maxBytes: number;
  }>(`${MEDILOOP_API_BASE}/api/prescriptions/documents/upload/presign`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contentType }),
  });
  return body;
}

export async function completePrescriptionDocumentUpload(input: {
  documentId: string;
  key: string;
  contentType: string;
  fileSize: number;
  fileHash: string;
}): Promise<ApiPrescriptionDocument> {
  const body = await fetchJson<{ document: ApiPrescriptionDocument }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/documents/upload/complete`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  return body.document;
}

export type AttestedUploadContentSource =
  | "linked_e_prescription"
  | "ocr_hints_only"
  | "attestation_metadata_only";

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
    provider: string;
    signingLevel: string;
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

export interface ApiAttestedUploadArtifactView {
  artifact: {
    id: string;
    prescriptionDocumentId: string;
    attestationId: string;
    contentSource: AttestedUploadContentSource;
    status: string;
    snapshotHash: string;
    verificationReference: string;
    verificationPath: string;
    snapshot: AttestedUploadSnapshotV1;
    createdAt: string;
  };
  verificationUrl: string;
  qrPayload: string;
  pdfDownloadUrl: string | null;
}

export async function getAttestedUploadArtifact(
  documentId: string,
): Promise<ApiAttestedUploadArtifactView> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/prescriptions/documents/${
      encodeURIComponent(documentId)
    }/attested-artifact`,
    { method: "GET" },
  );
}

export async function linkPrescriptionDocument(
  documentId: string,
  prescriptionId: string,
): Promise<{
  document: ApiPrescriptionDocument;
  linkedPrescription: ApiLinkedPrescriptionSummary;
}> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/prescriptions/documents/${
      encodeURIComponent(documentId)
    }/link-prescription`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prescriptionId }),
    },
  );
}

export async function sha256HexFromFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
