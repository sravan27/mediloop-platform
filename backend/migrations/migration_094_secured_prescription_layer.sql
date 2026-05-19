-- Migration 094: Mediloop secured prescription layer (Level 2)
--
-- Adds security-level / jurisdiction / official-submission-status columns on
-- prescriptions, artifact storage, and opaque verification tokens.
-- Sync CHECK lists with backend/modules/prescriptions/types/statuses.ts.

-- ---------------------------------------------------------------------------
-- prescriptions — secured layer metadata
-- ---------------------------------------------------------------------------

ALTER TABLE public.prescriptions
  ADD COLUMN IF NOT EXISTS prescription_security_level TEXT NOT NULL DEFAULT 'internal'
    CHECK (prescription_security_level IN (
      'internal',
      'mediloop_secured',
      'official_national'
    ));

ALTER TABLE public.prescriptions
  ADD COLUMN IF NOT EXISTS jurisdiction TEXT NOT NULL DEFAULT 'FR'
    CHECK (jurisdiction IN ('FR', 'LU', 'EU_OTHER'));

ALTER TABLE public.prescriptions
  ADD COLUMN IF NOT EXISTS official_submission_status TEXT NOT NULL DEFAULT 'not_applicable'
    CHECK (official_submission_status IN (
      'not_applicable',
      'pending',
      'submitted',
      'accepted',
      'rejected',
      'unavailable'
    ));

-- Backfill jurisdiction from country_code where possible.
UPDATE public.prescriptions
   SET jurisdiction = CASE country_code
     WHEN 'FR' THEN 'FR'
     WHEN 'LU' THEN 'LU'
     ELSE 'EU_OTHER'
   END
 WHERE jurisdiction IS NULL OR jurisdiction = 'FR';

CREATE INDEX IF NOT EXISTS idx_prescriptions_security_level
  ON public.prescriptions (prescription_security_level);

CREATE INDEX IF NOT EXISTS idx_prescriptions_jurisdiction
  ON public.prescriptions (jurisdiction);

-- ---------------------------------------------------------------------------
-- secured_prescription_artifacts
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.secured_prescription_artifacts (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id         UUID NOT NULL REFERENCES public.prescriptions(id) ON DELETE CASCADE,
  artifact_type           TEXT NOT NULL
                            CHECK (artifact_type IN (
                              'signed_pdf',
                              'verification_qr',
                              'canonical_payload',
                              'signature_manifest'
                            )),
  payload_hash            TEXT NOT NULL CHECK (char_length(payload_hash) = 64),
  signature_algorithm     TEXT NULL,
  signed_by_user_id       UUID NOT NULL,
  signed_by_membership_id UUID NOT NULL,
  professional_tenant_id  UUID NOT NULL,
  jurisdiction            TEXT NOT NULL
                            CHECK (jurisdiction IN ('FR', 'LU', 'EU_OTHER')),
  expires_at              TIMESTAMPTZ NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at              TIMESTAMPTZ NULL,
  metadata                JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_secured_artifacts_prescription
  ON public.secured_prescription_artifacts (prescription_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_secured_artifacts_active_canonical
  ON public.secured_prescription_artifacts (prescription_id, created_at DESC)
  WHERE artifact_type = 'canonical_payload' AND revoked_at IS NULL;

-- ---------------------------------------------------------------------------
-- prescription_verification_tokens — opaque public verify lookup (hash only)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.prescription_verification_tokens (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id   UUID NOT NULL REFERENCES public.prescriptions(id) ON DELETE CASCADE,
  artifact_id       UUID NOT NULL REFERENCES public.secured_prescription_artifacts(id) ON DELETE CASCADE,
  token_hash        TEXT NOT NULL CHECK (char_length(token_hash) = 64),
  expires_at        TIMESTAMPTZ NOT NULL,
  revoked_at        TIMESTAMPTZ NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_prescription_verification_token_hash UNIQUE (token_hash)
);

CREATE INDEX IF NOT EXISTS idx_prescription_verification_tokens_prescription
  ON public.prescription_verification_tokens (prescription_id);
