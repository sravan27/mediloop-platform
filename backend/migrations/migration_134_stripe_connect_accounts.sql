-- ===========================================================================
-- migration_134_stripe_connect_accounts.sql
-- PR 2 — Tenant-scoped Stripe Connect onboarding (Rail A payouts only).
-- ===========================================================================

CREATE TABLE IF NOT EXISTS public.stripe_connect_accounts (
  tenant_id UUID PRIMARY KEY
    REFERENCES public.tenants(id) ON DELETE CASCADE,
  jurisdiction TEXT NOT NULL DEFAULT 'LU',
  connect_account_type TEXT NOT NULL DEFAULT 'express'
    CHECK (connect_account_type IN ('express', 'standard', 'custom')),
  stripe_connect_account_id TEXT UNIQUE,
  onboarding_status TEXT NOT NULL DEFAULT 'not_started'
    CHECK (onboarding_status IN (
      'not_started',
      'pending_verification',
      'action_required',
      'ready_for_payouts',
      'suspended'
    )),
  charges_enabled BOOLEAN NOT NULL DEFAULT false,
  payouts_enabled BOOLEAN NOT NULL DEFAULT false,
  requirements_currently_due JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_connect_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stripe_connect_accounts_stripe_id
  ON public.stripe_connect_accounts (stripe_connect_account_id)
  WHERE stripe_connect_account_id IS NOT NULL;

COMMENT ON TABLE public.stripe_connect_accounts IS
  'PR2 — Stripe Connect onboarding per professional tenant. Mediloop stores no bank details.';

CREATE OR REPLACE FUNCTION trg_stripe_connect_accounts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_stripe_connect_accounts_updated_at
  ON public.stripe_connect_accounts;
CREATE TRIGGER trg_stripe_connect_accounts_updated_at
  BEFORE UPDATE ON public.stripe_connect_accounts
  FOR EACH ROW
  EXECUTE FUNCTION trg_stripe_connect_accounts_updated_at();
