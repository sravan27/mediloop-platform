-- ===========================================================================
-- migration_130_national_provider_links.sql
-- PR 3 — Luxembourg CNS provider linking (tenant-scoped references only).
-- No national portal passwords; verification via API/manual ops later.
-- ===========================================================================

CREATE TABLE IF NOT EXISTS public.national_provider_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  jurisdiction TEXT NOT NULL DEFAULT 'LU',
  national_provider_id TEXT,
  national_establishment_id TEXT,
  national_link_status TEXT NOT NULL DEFAULT 'not_linked',
  verified_at TIMESTAMPTZ,
  last_checked_at TIMESTAMPTZ,
  verification_source TEXT,
  verification_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT national_provider_links_tenant_unique UNIQUE (tenant_id),
  CONSTRAINT national_provider_links_jurisdiction_check CHECK (
    jurisdiction IN ('LU', 'FR')
  ),
  CONSTRAINT national_provider_links_status_check CHECK (
    national_link_status IN (
      'not_linked',
      'pending_verification',
      'linked',
      'suspended'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_national_provider_links_status
  ON public.national_provider_links (national_link_status);

CREATE INDEX IF NOT EXISTS idx_national_provider_links_jurisdiction
  ON public.national_provider_links (jurisdiction);

COMMENT ON TABLE public.national_provider_links IS
  'Per professional tenant link to national insurer/provider registry (CNS LU, CPAM FR stub).';
