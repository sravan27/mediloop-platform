-- Migration 124: OCR results + doctor email lookups (Phase 2 / PR B)

CREATE TABLE IF NOT EXISTS public.prescription_ocr_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_document_id UUID NOT NULL REFERENCES public.prescription_documents(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'mock',
  status TEXT NOT NULL DEFAULT 'COMPLETED',
  raw_text TEXT NULL,
  extracted_doctor_name TEXT NULL,
  extracted_doctor_email TEXT NULL,
  extracted_rpps TEXT NULL,
  extracted_patient_name TEXT NULL,
  confidence JSONB NULL,
  error_message TEXT NULL,
  processed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_prescription_ocr_results_document
  ON public.prescription_ocr_results (prescription_document_id);

CREATE TABLE IF NOT EXISTS public.prescription_doctor_email_lookups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_document_id UUID NOT NULL REFERENCES public.prescription_documents(id) ON DELETE CASCADE,
  ocr_result_id UUID NULL REFERENCES public.prescription_ocr_results(id) ON DELETE SET NULL,
  lookup_source TEXT NOT NULL,
  input_email TEXT NOT NULL,
  input_name TEXT NULL,
  matched_doctor_id UUID NULL,
  matched_doctor_name TEXT NULL,
  matched_doctor_email TEXT NULL,
  match_status TEXT NOT NULL DEFAULT 'PENDING',
  confirmed_by_patient_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prescription_doctor_email_lookups_document
  ON public.prescription_doctor_email_lookups (prescription_document_id, created_at DESC);
