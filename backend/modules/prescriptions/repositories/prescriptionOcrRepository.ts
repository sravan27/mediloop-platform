import { postgresService } from "../../../shared/services/postgresService.ts";
import type {
  PrescriptionDoctorEmailLookupRow,
  PrescriptionOcrResultRow,
} from "../types/prescriptionTrust.types.ts";

function mapOcrResult(row: Record<string, unknown>): PrescriptionOcrResultRow {
  return {
    id: String(row.id),
    prescriptionDocumentId: String(row.prescription_document_id),
    provider: String(row.provider),
    status: String(row.status),
    rawText: row.raw_text ? String(row.raw_text) : null,
    extractedDoctorName: row.extracted_doctor_name
      ? String(row.extracted_doctor_name)
      : null,
    extractedDoctorEmail: row.extracted_doctor_email
      ? String(row.extracted_doctor_email)
      : null,
    extractedRpps: row.extracted_rpps ? String(row.extracted_rpps) : null,
    extractedPatientName: row.extracted_patient_name
      ? String(row.extracted_patient_name)
      : null,
    confidence: (row.confidence as Record<string, unknown> | null) ?? null,
    errorMessage: row.error_message ? String(row.error_message) : null,
    processedAt: row.processed_at ? String(row.processed_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapDoctorLookup(
  row: Record<string, unknown>,
): PrescriptionDoctorEmailLookupRow {
  return {
    id: String(row.id),
    prescriptionDocumentId: String(row.prescription_document_id),
    ocrResultId: row.ocr_result_id ? String(row.ocr_result_id) : null,
    lookupSource: String(row.lookup_source),
    inputEmail: String(row.input_email),
    inputName: row.input_name ? String(row.input_name) : null,
    matchedDoctorId: row.matched_doctor_id ? String(row.matched_doctor_id) : null,
    matchedDoctorName: row.matched_doctor_name
      ? String(row.matched_doctor_name)
      : null,
    matchedDoctorEmail: row.matched_doctor_email
      ? String(row.matched_doctor_email)
      : null,
    matchStatus: String(row.match_status),
    confirmedByPatientAt: row.confirmed_by_patient_at
      ? String(row.confirmed_by_patient_at)
      : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export const prescriptionOcrRepository = {
  async insertOcrResult(input: {
    prescriptionDocumentId: string;
    provider: string;
    status: string;
    rawText?: string | null;
    extractedDoctorName?: string | null;
    extractedDoctorEmail?: string | null;
    extractedRpps?: string | null;
    extractedPatientName?: string | null;
    confidence?: Record<string, unknown> | null;
    errorMessage?: string | null;
    processedAt?: string | null;
  }): Promise<PrescriptionOcrResultRow> {
    const result = await postgresService.query(
      `INSERT INTO public.prescription_ocr_results (
        prescription_document_id, provider, status,
        raw_text, extracted_doctor_name, extracted_doctor_email,
        extracted_rpps, extracted_patient_name, confidence,
        error_message, processed_at
      ) VALUES (
        $1::uuid, $2, $3,
        $4, $5, $6,
        $7, $8, $9::jsonb,
        $10, $11::timestamptz
      )
      ON CONFLICT (prescription_document_id) DO UPDATE SET
        provider = EXCLUDED.provider,
        status = EXCLUDED.status,
        raw_text = EXCLUDED.raw_text,
        extracted_doctor_name = EXCLUDED.extracted_doctor_name,
        extracted_doctor_email = EXCLUDED.extracted_doctor_email,
        extracted_rpps = EXCLUDED.extracted_rpps,
        extracted_patient_name = EXCLUDED.extracted_patient_name,
        confidence = EXCLUDED.confidence,
        error_message = EXCLUDED.error_message,
        processed_at = EXCLUDED.processed_at,
        updated_at = now()
      RETURNING *`,
      [
        input.prescriptionDocumentId,
        input.provider,
        input.status,
        input.rawText ?? null,
        input.extractedDoctorName ?? null,
        input.extractedDoctorEmail ?? null,
        input.extractedRpps ?? null,
        input.extractedPatientName ?? null,
        input.confidence ? JSON.stringify(input.confidence) : null,
        input.errorMessage ?? null,
        input.processedAt ?? null,
      ],
    );
    return mapOcrResult(result.rows[0] as Record<string, unknown>);
  },

  async getOcrResultByDocumentId(
    documentId: string,
  ): Promise<PrescriptionOcrResultRow | null> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_ocr_results
       WHERE prescription_document_id = $1::uuid
       LIMIT 1`,
      [documentId],
    );
    if (!result.rows.length) return null;
    return mapOcrResult(result.rows[0] as Record<string, unknown>);
  },

  async insertDoctorEmailLookup(input: {
    prescriptionDocumentId: string;
    ocrResultId?: string | null;
    lookupSource: string;
    inputEmail: string;
    inputName?: string | null;
    matchedDoctorId?: string | null;
    matchedDoctorName?: string | null;
    matchedDoctorEmail?: string | null;
    matchStatus: string;
  }): Promise<PrescriptionDoctorEmailLookupRow> {
    const result = await postgresService.query(
      `INSERT INTO public.prescription_doctor_email_lookups (
        prescription_document_id, ocr_result_id, lookup_source,
        input_email, input_name,
        matched_doctor_id, matched_doctor_name, matched_doctor_email,
        match_status
      ) VALUES (
        $1::uuid, $2::uuid, $3,
        $4, $5,
        $6::uuid, $7, $8,
        $9
      )
      RETURNING *`,
      [
        input.prescriptionDocumentId,
        input.ocrResultId ?? null,
        input.lookupSource,
        input.inputEmail,
        input.inputName ?? null,
        input.matchedDoctorId ?? null,
        input.matchedDoctorName ?? null,
        input.matchedDoctorEmail ?? null,
        input.matchStatus,
      ],
    );
    return mapDoctorLookup(result.rows[0] as Record<string, unknown>);
  },

  async confirmDoctorEmailLookup(
    lookupId: string,
    documentId: string,
  ): Promise<PrescriptionDoctorEmailLookupRow | null> {
    const result = await postgresService.query(
      `UPDATE public.prescription_doctor_email_lookups
       SET match_status = 'CONFIRMED',
           confirmed_by_patient_at = now(),
           updated_at = now()
       WHERE id = $1::uuid
         AND prescription_document_id = $2::uuid
       RETURNING *`,
      [lookupId, documentId],
    );
    if (!result.rows.length) return null;
    return mapDoctorLookup(result.rows[0] as Record<string, unknown>);
  },

  async listDoctorEmailLookups(
    documentId: string,
  ): Promise<PrescriptionDoctorEmailLookupRow[]> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_doctor_email_lookups
       WHERE prescription_document_id = $1::uuid
       ORDER BY created_at DESC`,
      [documentId],
    );
    return result.rows.map((row) =>
      mapDoctorLookup(row as Record<string, unknown>)
    );
  },

  async getLatestDoctorEmailLookup(
    documentId: string,
  ): Promise<PrescriptionDoctorEmailLookupRow | null> {
    const result = await postgresService.query(
      `SELECT * FROM public.prescription_doctor_email_lookups
       WHERE prescription_document_id = $1::uuid
       ORDER BY created_at DESC
       LIMIT 1`,
      [documentId],
    );
    if (!result.rows.length) return null;
    return mapDoctorLookup(result.rows[0] as Record<string, unknown>);
  },
};
