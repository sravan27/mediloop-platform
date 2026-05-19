-- Migration 096: Recurring secured refill linkage (Mediloop Level 2 refills)
--
-- Links approved refill_requests to versioned secured_prescription_artifacts.
-- Plans opt in/out via secured_refill_mode; feature flag gates mint-on-approve.

ALTER TABLE public.recurring_prescription_plans
  ADD COLUMN IF NOT EXISTS secured_refill_mode TEXT NOT NULL DEFAULT 'inherit'
    CHECK (secured_refill_mode IN ('inherit', 'required', 'off'));

COMMENT ON COLUMN public.recurring_prescription_plans.secured_refill_mode IS
  'inherit: mint on approve when a non-revoked canonical secured artifact exists; '
  'required: approval fails if secured artifact cannot be minted; '
  'off: never mint on refill approval.';

ALTER TABLE public.refill_requests
  ADD COLUMN IF NOT EXISTS secured_artifact_id UUID NULL
    REFERENCES public.secured_prescription_artifacts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_refill_requests_secured_artifact
  ON public.refill_requests (secured_artifact_id)
  WHERE secured_artifact_id IS NOT NULL;

COMMENT ON COLUMN public.refill_requests.secured_artifact_id IS
  'Canonical secured artifact minted at doctor approval for this refill cycle; historical when superseded.';
