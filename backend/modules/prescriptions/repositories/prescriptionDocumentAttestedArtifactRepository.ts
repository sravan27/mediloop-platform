import { postgresService } from "../../../shared/services/postgresService.ts";
import type {
  AttestedUploadArtifactStatus,
  AttestedUploadContentSource,
  AttestedUploadSnapshotV1,
  PrescriptionDocumentAttestedArtifactRow,
} from "../types/attestedUploadArtifact.types.ts";

function mapRow(row: Record<string, unknown>): PrescriptionDocumentAttestedArtifactRow {
  return {
    id: String(row.id),
    prescriptionDocumentId: String(row.prescription_document_id),
    attestationId: String(row.attestation_id),
    contentSource: String(row.content_source) as AttestedUploadContentSource,
    snapshotJson: row.snapshot_json as AttestedUploadSnapshotV1,
    snapshotHash: String(row.snapshot_hash),
    verificationReference: String(row.verification_reference),
    verificationPath: String(row.verification_path),
    renderedPdfR2Key: row.rendered_pdf_r2_key
      ? String(row.rendered_pdf_r2_key)
      : null,
    status: String(row.status) as AttestedUploadArtifactStatus,
    createdAt: String(row.created_at),
  };
}

export const prescriptionDocumentAttestedArtifactRepository = {
  async supersedeActiveForDocument(documentId: string): Promise<number> {
    const result = await postgresService.query(
      `UPDATE public.prescription_document_attested_artifacts
       SET status = 'superseded'
       WHERE prescription_document_id = $1::uuid
         AND status = 'active'`,
      [documentId],
    );
    return result.rowCount ?? 0;
  },

  async insertArtifact(input: {
    prescriptionDocumentId: string;
    attestationId: string;
    contentSource: AttestedUploadContentSource;
    snapshotJson: AttestedUploadSnapshotV1;
    snapshotHash: string;
    verificationReference: string;
    verificationPath: string;
    renderedPdfR2Key?: string | null;
    status?: AttestedUploadArtifactStatus;
  }): Promise<PrescriptionDocumentAttestedArtifactRow> {
    const result = await postgresService.query(
      `INSERT INTO public.prescription_document_attested_artifacts (
        prescription_document_id, attestation_id, content_source,
        snapshot_json, snapshot_hash, verification_reference,
        verification_path, rendered_pdf_r2_key, status
      ) VALUES (
        $1::uuid, $2::uuid, $3,
        $4::jsonb, $5, $6,
        $7, $8, $9
      )
      RETURNING *`,
      [
        input.prescriptionDocumentId,
        input.attestationId,
        input.contentSource,
        JSON.stringify(input.snapshotJson),
        input.snapshotHash,
        input.verificationReference,
        input.verificationPath,
        input.renderedPdfR2Key ?? null,
        input.status ?? "active",
      ],
    );
    return mapRow(result.rows[0] as Record<string, unknown>);
  },

  async getById(id: string): Promise<PrescriptionDocumentAttestedArtifactRow | null> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_document_attested_artifacts
       WHERE id = $1::uuid
       LIMIT 1`,
      [id],
    );
    if (!result.rows.length) return null;
    return mapRow(result.rows[0] as Record<string, unknown>);
  },

  async getActiveByDocumentId(
    documentId: string,
  ): Promise<PrescriptionDocumentAttestedArtifactRow | null> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_document_attested_artifacts
       WHERE prescription_document_id = $1::uuid
         AND status = 'active'
       LIMIT 1`,
      [documentId],
    );
    if (!result.rows.length) return null;
    return mapRow(result.rows[0] as Record<string, unknown>);
  },

  async getByVerificationReference(
    verificationReference: string,
  ): Promise<PrescriptionDocumentAttestedArtifactRow | null> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_document_attested_artifacts
       WHERE verification_reference = $1
       LIMIT 1`,
      [verificationReference],
    );
    if (!result.rows.length) return null;
    return mapRow(result.rows[0] as Record<string, unknown>);
  },

  async updateRenderedPdfR2Key(
    id: string,
    renderedPdfR2Key: string | null,
  ): Promise<PrescriptionDocumentAttestedArtifactRow | null> {
    const result = await postgresService.query(
      `UPDATE public.prescription_document_attested_artifacts
       SET rendered_pdf_r2_key = $2
       WHERE id = $1::uuid
       RETURNING *`,
      [id, renderedPdfR2Key],
    );
    if (!result.rows.length) return null;
    return mapRow(result.rows[0] as Record<string, unknown>);
  },
};
