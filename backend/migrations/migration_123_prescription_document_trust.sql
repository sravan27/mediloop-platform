-- Migration 123: Patient-uploaded prescription documents + trust trail (Phase 1)

CREATE TABLE IF NOT EXISTS public.prescription_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id UUID NULL REFERENCES public.prescriptions(id) ON DELETE SET NULL,
  patient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  uploaded_by_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  original_file_url TEXT NOT NULL,
  original_file_key TEXT NOT NULL,
  original_file_hash TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL,
  upload_source TEXT NOT NULL DEFAULT 'patient_dashboard',
  trust_status TEXT NOT NULL DEFAULT 'PATIENT_UPLOADED',
  ocr_status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prescription_documents_patient_created
  ON public.prescription_documents (patient_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.prescription_integrity_proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_document_id UUID NOT NULL REFERENCES public.prescription_documents(id) ON DELETE CASCADE,
  hash_algorithm TEXT NOT NULL DEFAULT 'SHA-256',
  document_hash TEXT NOT NULL,
  timestamp_provider TEXT NULL,
  timestamp_token TEXT NULL,
  timestamped_at TIMESTAMPTZ NULL,
  seal_provider TEXT NULL,
  seal_transaction_id TEXT NULL,
  proof_payload JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_prescription_integrity_proofs_document
  ON public.prescription_integrity_proofs (prescription_document_id);

CREATE TABLE IF NOT EXISTS public.prescription_trust_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_document_id UUID NOT NULL REFERENCES public.prescription_documents(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  actor_id UUID NULL,
  actor_email TEXT NULL,
  provider TEXT NULL,
  metadata JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prescription_trust_events_document_created
  ON public.prescription_trust_events (prescription_document_id, created_at ASC);
