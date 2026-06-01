-- Migration 129: Attested digital artifacts for patient-uploaded prescriptions (PR H1)

CREATE TABLE IF NOT EXISTS public.prescription_document_attested_artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_document_id UUID NOT NULL
    REFERENCES public.prescription_documents(id) ON DELETE CASCADE,
  attestation_id UUID NOT NULL
    REFERENCES public.prescription_doctor_attestations(id) ON DELETE CASCADE,
  content_source TEXT NOT NULL
    CHECK (content_source IN (
      'linked_e_prescription',
      'ocr_hints_only',
      'attestation_metadata_only'
    )),
  snapshot_json JSONB NOT NULL,
  snapshot_hash TEXT NOT NULL,
  verification_reference TEXT NOT NULL,
  verification_path TEXT NOT NULL,
  rendered_pdf_r2_key TEXT NULL,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'superseded', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_prescription_document_attested_artifacts_active_document
  ON public.prescription_document_attested_artifacts (prescription_document_id)
  WHERE status = 'active';

CREATE UNIQUE INDEX IF NOT EXISTS idx_prescription_document_attested_artifacts_verification_ref
  ON public.prescription_document_attested_artifacts (verification_reference);

CREATE INDEX IF NOT EXISTS idx_prescription_document_attested_artifacts_document_created
  ON public.prescription_document_attested_artifacts (prescription_document_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_prescription_document_attested_artifacts_attestation
  ON public.prescription_document_attested_artifacts (attestation_id);
