-- Migration 095: Secured prescription operational hardening (PR 2)
--
-- Verification attempt audit trail (no PHI). Artifact supersession metadata
-- is stored in existing metadata JSONB + revoked_at.

-- ---------------------------------------------------------------------------
-- prescription_verification_attempts — safe audit (hash prefix only)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.prescription_verification_attempts (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id       UUID NULL REFERENCES public.prescriptions(id) ON DELETE SET NULL,
  artifact_id           UUID NULL REFERENCES public.secured_prescription_artifacts(id) ON DELETE SET NULL,
  token_hash_prefix     TEXT NULL CHECK (token_hash_prefix IS NULL OR char_length(token_hash_prefix) <= 16),
  verification_result   TEXT NOT NULL
                          CHECK (verification_result IN (
                            'valid',
                            'expired',
                            'revoked',
                            'superseded',
                            'not_found'
                          )),
  verification_channel  TEXT NOT NULL
                          CHECK (verification_channel IN (
                            'public',
                            'authenticated_pharmacy',
                            'authenticated_prescriber',
                            'authenticated_patient'
                          )),
  actor_user_id         UUID NULL,
  actor_tenant_id       UUID NULL,
  ip_address            INET NULL,
  user_agent            TEXT NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prescription_verification_attempts_prescription
  ON public.prescription_verification_attempts (prescription_id, created_at DESC)
  WHERE prescription_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_prescription_verification_attempts_result
  ON public.prescription_verification_attempts (verification_result, created_at DESC);

COMMENT ON TABLE public.prescription_verification_attempts IS
  'Audit trail for Mediloop secured prescription verification. Stores token hash prefix only — no PHI.';
