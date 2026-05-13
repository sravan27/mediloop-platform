-- Phase 1: 1:1 clinical messaging (doctor↔patient, pharmacist↔patient).
-- One conversation row per (context, tenant, professional, patient).

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type WHERE typname = 'clinical_conversation_context'
  ) THEN
    CREATE TYPE public.clinical_conversation_context AS ENUM (
      'doctor_patient',
      'pharmacist_patient'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.clinical_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  context public.clinical_conversation_context NOT NULL,
  professional_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  patient_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  last_message_at TIMESTAMPTZ,
  last_message_preview TEXT,
  professional_last_read_at TIMESTAMPTZ,
  patient_last_read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT clinical_conversations_distinct_pair UNIQUE (
    context,
    tenant_id,
    professional_user_id,
    patient_user_id
  ),
  CONSTRAINT clinical_conversations_distinct_users CHECK (
    professional_user_id <> patient_user_id
  )
);

CREATE INDEX IF NOT EXISTS idx_clinical_conversations_prof_tenant_last
  ON public.clinical_conversations (professional_user_id, tenant_id, last_message_at DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS idx_clinical_conversations_patient_last
  ON public.clinical_conversations (patient_user_id, last_message_at DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS idx_clinical_conversations_tenant
  ON public.clinical_conversations (tenant_id);

CREATE TABLE IF NOT EXISTS public.clinical_conversation_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.clinical_conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT clinical_conversation_messages_body_nonempty
    CHECK (char_length(trim(body)) > 0 AND char_length(body) <= 8000)
);

CREATE INDEX IF NOT EXISTS idx_clinical_conv_msgs_conv_created
  ON public.clinical_conversation_messages (conversation_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_clinical_conv_msgs_sender
  ON public.clinical_conversation_messages (sender_id);

COMMENT ON TABLE public.clinical_conversations IS
  'Direct clinical messaging thread between one professional (doctor or pharmacist) and one patient; scoped by workspace tenant.';

COMMENT ON TABLE public.clinical_conversation_messages IS
  'Messages for clinical_conversations; access enforced in API (JWT + relationship checks).';

COMMIT;
