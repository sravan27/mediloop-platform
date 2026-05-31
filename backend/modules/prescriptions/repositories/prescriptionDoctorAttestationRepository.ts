import { postgresService } from "../../../shared/services/postgresService.ts";
import type { PrescriptionDoctorAttestationRow } from "../types/prescriptionTrust.types.ts";

function mapAttestation(
  row: Record<string, unknown>,
): PrescriptionDoctorAttestationRow {
  return {
    id: String(row.id),
    prescriptionDocumentId: String(row.prescription_document_id),
    doctorEmailLookupId: row.doctor_email_lookup_id
      ? String(row.doctor_email_lookup_id)
      : null,
    doctorEmail: String(row.doctor_email),
    matchedDoctorId: row.matched_doctor_id ? String(row.matched_doctor_id) : null,
    token: String(row.token),
    status: String(row.status),
    provider: String(row.provider),
    requestedByPatientId: String(row.requested_by_patient_id),
    requestedAt: String(row.requested_at),
    expiresAt: String(row.expires_at),
    openedAt: row.opened_at ? String(row.opened_at) : null,
    attestedAt: row.attested_at ? String(row.attested_at) : null,
    declinedAt: row.declined_at ? String(row.declined_at) : null,
    externalSessionId: row.external_session_id
      ? String(row.external_session_id)
      : null,
    externalReference: row.external_reference
      ? String(row.external_reference)
      : null,
    attestationMetadata:
      (row.attestation_metadata as Record<string, unknown> | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export const prescriptionDoctorAttestationRepository = {
  async insertAttestation(input: {
    prescriptionDocumentId: string;
    doctorEmailLookupId?: string | null;
    doctorEmail: string;
    matchedDoctorId?: string | null;
    token: string;
    requestedByPatientId: string;
    expiresAt: string;
    provider?: string;
    externalSessionId?: string | null;
    externalReference?: string | null;
    attestationMetadata?: Record<string, unknown> | null;
  }): Promise<PrescriptionDoctorAttestationRow> {
    const result = await postgresService.query(
      `INSERT INTO public.prescription_doctor_attestations (
        prescription_document_id, doctor_email_lookup_id, doctor_email,
        matched_doctor_id, token, requested_by_patient_id, expires_at, provider,
        external_session_id, external_reference, attestation_metadata
      ) VALUES (
        $1::uuid, $2::uuid, $3,
        $4::uuid, $5, $6::uuid, $7::timestamptz, $8,
        $9, $10, $11::jsonb
      )
      RETURNING *`,
      [
        input.prescriptionDocumentId,
        input.doctorEmailLookupId ?? null,
        input.doctorEmail,
        input.matchedDoctorId ?? null,
        input.token,
        input.requestedByPatientId,
        input.expiresAt,
        input.provider ?? "email_link",
        input.externalSessionId ?? null,
        input.externalReference ?? null,
        input.attestationMetadata
          ? JSON.stringify(input.attestationMetadata)
          : null,
      ],
    );
    return mapAttestation(result.rows[0] as Record<string, unknown>);
  },

  async getById(id: string): Promise<PrescriptionDoctorAttestationRow | null> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_doctor_attestations
       WHERE id = $1::uuid
       LIMIT 1`,
      [id],
    );
    if (!result.rows.length) return null;
    return mapAttestation(result.rows[0] as Record<string, unknown>);
  },

  async updateAttestationMetadata(
    id: string,
    patch: Record<string, unknown>,
  ): Promise<void> {
    await postgresService.query(
      `UPDATE public.prescription_doctor_attestations
       SET attestation_metadata = COALESCE(attestation_metadata, '{}'::jsonb) || $2::jsonb,
           updated_at = now()
       WHERE id = $1::uuid`,
      [id, JSON.stringify(patch)],
    );
  },

  async updateExternalSession(input: {
    id: string;
    externalSessionId?: string | null;
    externalReference?: string | null;
    attestationMetadata?: Record<string, unknown> | null;
  }): Promise<void> {
    await postgresService.query(
      `UPDATE public.prescription_doctor_attestations
       SET external_session_id = COALESCE($2, external_session_id),
           external_reference = COALESCE($3, external_reference),
           attestation_metadata = CASE
             WHEN $4::jsonb IS NULL THEN attestation_metadata
             ELSE COALESCE(attestation_metadata, '{}'::jsonb) || $4::jsonb
           END,
           updated_at = now()
       WHERE id = $1::uuid`,
      [
        input.id,
        input.externalSessionId ?? null,
        input.externalReference ?? null,
        input.attestationMetadata
          ? JSON.stringify(input.attestationMetadata)
          : null,
      ],
    );
  },

  async getByToken(token: string): Promise<PrescriptionDoctorAttestationRow | null> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_doctor_attestations
       WHERE token = $1
       LIMIT 1`,
      [token],
    );
    if (!result.rows.length) return null;
    return mapAttestation(result.rows[0] as Record<string, unknown>);
  },

  async getActiveByDocumentId(
    documentId: string,
  ): Promise<PrescriptionDoctorAttestationRow | null> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_doctor_attestations
       WHERE prescription_document_id = $1::uuid
         AND status IN ('pending','opened')
       ORDER BY created_at DESC
       LIMIT 1`,
      [documentId],
    );
    if (!result.rows.length) return null;
    return mapAttestation(result.rows[0] as Record<string, unknown>);
  },

  async getLatestByDocumentId(
    documentId: string,
  ): Promise<PrescriptionDoctorAttestationRow | null> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_doctor_attestations
       WHERE prescription_document_id = $1::uuid
       ORDER BY created_at DESC
       LIMIT 1`,
      [documentId],
    );
    if (!result.rows.length) return null;
    return mapAttestation(result.rows[0] as Record<string, unknown>);
  },

  async markOpened(id: string): Promise<void> {
    await postgresService.query(
      `UPDATE public.prescription_doctor_attestations
       SET status = CASE WHEN status = 'pending' THEN 'opened' ELSE status END,
           opened_at = COALESCE(opened_at, now()),
           updated_at = now()
       WHERE id = $1::uuid`,
      [id],
    );
  },

  async markExpired(id: string): Promise<void> {
    await postgresService.query(
      `UPDATE public.prescription_doctor_attestations
       SET status = 'expired', updated_at = now()
       WHERE id = $1::uuid`,
      [id],
    );
  },

  async markAttested(
    id: string,
    metadata?: Record<string, unknown> | null,
  ): Promise<PrescriptionDoctorAttestationRow | null> {
    const result = await postgresService.query(
      `UPDATE public.prescription_doctor_attestations
       SET status = 'attested',
           attested_at = now(),
           attestation_metadata = COALESCE($2::jsonb, attestation_metadata),
           updated_at = now()
       WHERE id = $1::uuid
         AND status IN ('pending','opened')
       RETURNING *`,
      [id, metadata ? JSON.stringify(metadata) : null],
    );
    if (!result.rows.length) return null;
    return mapAttestation(result.rows[0] as Record<string, unknown>);
  },

  async markDeclined(
    id: string,
    metadata?: Record<string, unknown> | null,
  ): Promise<PrescriptionDoctorAttestationRow | null> {
    const result = await postgresService.query(
      `UPDATE public.prescription_doctor_attestations
       SET status = 'declined',
           declined_at = now(),
           attestation_metadata = COALESCE($2::jsonb, attestation_metadata),
           updated_at = now()
       WHERE id = $1::uuid
         AND status IN ('pending','opened')
       RETURNING *`,
      [id, metadata ? JSON.stringify(metadata) : null],
    );
    if (!result.rows.length) return null;
    return mapAttestation(result.rows[0] as Record<string, unknown>);
  },
};
