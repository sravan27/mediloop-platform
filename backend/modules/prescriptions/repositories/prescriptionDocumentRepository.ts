import { postgresService } from "../../../shared/services/postgresService.ts";
import type {
  PrescriptionDocumentRow,
  PrescriptionTrustEventRow,
  PrescriptionTrustStatus,
} from "../types/prescriptionTrust.types.ts";

function mapDocument(row: Record<string, unknown>): PrescriptionDocumentRow {
  return {
    id: String(row.id),
    prescriptionId: row.prescription_id ? String(row.prescription_id) : null,
    patientId: String(row.patient_id),
    uploadedByUserId: String(row.uploaded_by_user_id),
    originalFileUrl: String(row.original_file_url),
    originalFileKey: String(row.original_file_key),
    originalFileHash: String(row.original_file_hash),
    mimeType: String(row.mime_type),
    fileSize: Number(row.file_size),
    uploadSource: String(row.upload_source),
    trustStatus: String(row.trust_status) as PrescriptionTrustStatus,
    ocrStatus: String(row.ocr_status),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapTrustEvent(row: Record<string, unknown>): PrescriptionTrustEventRow {
  return {
    id: String(row.id),
    prescriptionDocumentId: String(row.prescription_document_id),
    eventType: String(row.event_type),
    actorType: String(row.actor_type),
    actorId: row.actor_id ? String(row.actor_id) : null,
    actorEmail: row.actor_email ? String(row.actor_email) : null,
    provider: row.provider ? String(row.provider) : null,
    metadata: (row.metadata as Record<string, unknown> | null) ?? null,
    createdAt: String(row.created_at),
  };
}

export const prescriptionDocumentRepository = {
  async insertDocument(input: {
    id: string;
    patientId: string;
    uploadedByUserId: string;
    originalFileUrl: string;
    originalFileKey: string;
    originalFileHash: string;
    mimeType: string;
    fileSize: number;
    uploadSource: string;
    trustStatus: PrescriptionTrustStatus;
  }): Promise<PrescriptionDocumentRow> {
    const result = await postgresService.query(
      `INSERT INTO public.prescription_documents (
        id, patient_id, uploaded_by_user_id,
        original_file_url, original_file_key, original_file_hash,
        mime_type, file_size, upload_source, trust_status
      ) VALUES (
        $1::uuid, $2::uuid, $3::uuid,
        $4, $5, $6,
        $7, $8, $9, $10
      )
      RETURNING *`,
      [
        input.id,
        input.patientId,
        input.uploadedByUserId,
        input.originalFileUrl,
        input.originalFileKey,
        input.originalFileHash,
        input.mimeType,
        input.fileSize,
        input.uploadSource,
        input.trustStatus,
      ],
    );
    return mapDocument(result.rows[0] as Record<string, unknown>);
  },

  async listByPatient(patientId: string): Promise<PrescriptionDocumentRow[]> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_documents
       WHERE patient_id = $1::uuid
       ORDER BY created_at DESC`,
      [patientId],
    );
    return result.rows.map((row) =>
      mapDocument(row as Record<string, unknown>)
    );
  },

  async getByIdForPatient(
    documentId: string,
    patientId: string,
  ): Promise<PrescriptionDocumentRow | null> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_documents
       WHERE id = $1::uuid AND patient_id = $2::uuid
       LIMIT 1`,
      [documentId, patientId],
    );
    if (!result.rows.length) return null;
    return mapDocument(result.rows[0] as Record<string, unknown>);
  },

  async getById(documentId: string): Promise<PrescriptionDocumentRow | null> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_documents
       WHERE id = $1::uuid
       LIMIT 1`,
      [documentId],
    );
    if (!result.rows.length) return null;
    return mapDocument(result.rows[0] as Record<string, unknown>);
  },

  async findByPrescriptionId(
    prescriptionId: string,
  ): Promise<PrescriptionDocumentRow | null> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_documents
       WHERE prescription_id = $1::uuid
       ORDER BY created_at DESC
       LIMIT 1`,
      [prescriptionId],
    );
    if (!result.rows.length) return null;
    return mapDocument(result.rows[0] as Record<string, unknown>);
  },

  async findLatestByPatientId(
    patientId: string,
  ): Promise<PrescriptionDocumentRow | null> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_documents
       WHERE patient_id = $1::uuid
       ORDER BY created_at DESC
       LIMIT 1`,
      [patientId],
    );
    if (!result.rows.length) return null;
    return mapDocument(result.rows[0] as Record<string, unknown>);
  },

  async listUnlinkedByPatientSince(
    patientId: string,
    withinDays: number,
  ): Promise<PrescriptionDocumentRow[]> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_documents
       WHERE patient_id = $1::uuid
         AND prescription_id IS NULL
         AND created_at >= now() - ($2::int || ' days')::interval
       ORDER BY created_at DESC`,
      [patientId, withinDays],
    );
    return result.rows.map((row) =>
      mapDocument(row as Record<string, unknown>)
    );
  },

  async linkToPrescription(
    documentId: string,
    prescriptionId: string,
  ): Promise<PrescriptionDocumentRow | null> {
    const result = await postgresService.query(
      `UPDATE public.prescription_documents
       SET prescription_id = $2::uuid, updated_at = now()
       WHERE id = $1::uuid
         AND prescription_id IS NULL
       RETURNING *`,
      [documentId, prescriptionId],
    );
    if (!result.rows.length) return null;
    return mapDocument(result.rows[0] as Record<string, unknown>);
  },

  async updateOcrStatus(documentId: string, ocrStatus: string): Promise<void> {
    await postgresService.query(
      `UPDATE public.prescription_documents
       SET ocr_status = $2, updated_at = now()
       WHERE id = $1::uuid`,
      [documentId, ocrStatus],
    );
  },

  async updateTrustStatus(
    documentId: string,
    trustStatus: PrescriptionTrustStatus,
  ): Promise<void> {
    await postgresService.query(
      `UPDATE public.prescription_documents
       SET trust_status = $2, updated_at = now()
       WHERE id = $1::uuid`,
      [documentId, trustStatus],
    );
  },

  async insertIntegrityProof(input: {
    prescriptionDocumentId: string;
    documentHash: string;
  }): Promise<void> {
    await postgresService.query(
      `INSERT INTO public.prescription_integrity_proofs (
        prescription_document_id, document_hash
      ) VALUES ($1::uuid, $2)
      ON CONFLICT (prescription_document_id) DO NOTHING`,
      [input.prescriptionDocumentId, input.documentHash],
    );
  },

  async insertTrustEvent(input: {
    prescriptionDocumentId: string;
    eventType: string;
    actorType: string;
    actorId?: string | null;
    actorEmail?: string | null;
    provider?: string | null;
    metadata?: Record<string, unknown> | null;
  }): Promise<PrescriptionTrustEventRow> {
    const result = await postgresService.query(
      `INSERT INTO public.prescription_trust_events (
        prescription_document_id, event_type, actor_type,
        actor_id, actor_email, provider, metadata
      ) VALUES (
        $1::uuid, $2, $3,
        $4::uuid, $5, $6, $7::jsonb
      )
      RETURNING *`,
      [
        input.prescriptionDocumentId,
        input.eventType,
        input.actorType,
        input.actorId ?? null,
        input.actorEmail ?? null,
        input.provider ?? null,
        input.metadata ? JSON.stringify(input.metadata) : null,
      ],
    );
    return mapTrustEvent(result.rows[0] as Record<string, unknown>);
  },

  async listTrustEvents(
    documentId: string,
  ): Promise<PrescriptionTrustEventRow[]> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_trust_events
       WHERE prescription_document_id = $1::uuid
       ORDER BY created_at ASC`,
      [documentId],
    );
    return result.rows.map((row) =>
      mapTrustEvent(row as Record<string, unknown>)
    );
  },
};
