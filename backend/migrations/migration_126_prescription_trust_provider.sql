-- Migration 126: Trust provider session fields for prescription doctor attestations (PR D)

ALTER TABLE public.prescription_doctor_attestations
  ADD COLUMN IF NOT EXISTS external_session_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS external_reference TEXT NULL;

ALTER TABLE public.prescription_doctor_attestations
  DROP CONSTRAINT IF EXISTS prescription_doctor_attestations_provider_check;

ALTER TABLE public.prescription_doctor_attestations
  ADD CONSTRAINT prescription_doctor_attestations_provider_check
  CHECK (provider IN ('email_link', 'mock', 'luxtrust', 'docaposte', 'manual'));

CREATE INDEX IF NOT EXISTS idx_prescription_doctor_attestations_external_session
  ON public.prescription_doctor_attestations (external_session_id)
  WHERE external_session_id IS NOT NULL;
