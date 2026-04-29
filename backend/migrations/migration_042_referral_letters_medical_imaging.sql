-- Doctor referral letters (colleague referrals) and patient medical imaging files (R2 keys).
BEGIN;

CREATE TABLE IF NOT EXISTS public.referral_letters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  professional_tenant_id UUID REFERENCES public.tenants (id) ON DELETE SET NULL,
  letter_type TEXT NOT NULL,
  reason TEXT,
  notes TEXT,
  body_html TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_referral_letters_doctor_tenant
  ON public.referral_letters (doctor_id, professional_tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_referral_letters_patient
  ON public.referral_letters (patient_id, created_at DESC);

COMMENT ON TABLE public.referral_letters IS
  'Referral letter drafts/sent by a doctor for a connected patient; workspace-scoped.';

CREATE TABLE IF NOT EXISTS public.medical_imaging_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  created_by_user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE SET NULL,
  r2_key TEXT NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'image/png',
  title TEXT,
  study_type TEXT,
  source_date DATE,
  byte_length INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_medical_imaging_patient
  ON public.medical_imaging_items (patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_medical_imaging_created_by
  ON public.medical_imaging_items (created_by_user_id);

COMMENT ON TABLE public.medical_imaging_items IS
  'Patient imaging files in R2; created by patient or a connected care provider.';

COMMIT;
