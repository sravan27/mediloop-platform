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

export async function getPrescriptionDocument(
  documentId: string,
): Promise<{
  document: ApiPrescriptionDocument;
  events: ApiPrescriptionTrustEvent[];
}> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/prescriptions/documents/${
      encodeURIComponent(documentId)
    }`,
    { method: "GET" },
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

export async function sha256HexFromFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
