-- Migration 125: Doctor attestation requests for patient-uploaded prescriptions (PR C)

CREATE TABLE IF NOT EXISTS public.prescription_doctor_attestations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_document_id UUID NOT NULL
    REFERENCES public.prescription_documents(id) ON DELETE CASCADE,
  doctor_email_lookup_id UUID NULL
    REFERENCES public.prescription_doctor_email_lookups(id) ON DELETE SET NULL,
  doctor_email TEXT NOT NULL,
  matched_doctor_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','opened','attested','declined','expired','revoked')),
  provider TEXT NOT NULL DEFAULT 'email_link'
    CHECK (provider IN ('email_link','luxtrust_future','manual')),
  requested_by_patient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  opened_at TIMESTAMPTZ NULL,
  attested_at TIMESTAMPTZ NULL,
  declined_at TIMESTAMPTZ NULL,
  attestation_metadata JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_prescription_doctor_attestations_active_document
  ON public.prescription_doctor_attestations (prescription_document_id)
  WHERE status IN ('pending','opened');

CREATE INDEX IF NOT EXISTS idx_prescription_doctor_attestations_token
  ON public.prescription_doctor_attestations (token);

CREATE INDEX IF NOT EXISTS idx_prescription_doctor_attestations_document_created
  ON public.prescription_doctor_attestations (prescription_document_id, created_at DESC);
