-- ===========================================================================
-- migration_136_marketplace_customer_auth_seed.sql
-- PR-2 — Role + session-partition tenant for marketplace customer auth.
-- Does not create user_tenants rows; tenant is for auth.jwt_sessions partition only.
-- ===========================================================================

BEGIN;

INSERT INTO public.roles (id, name, description)
VALUES (
  gen_random_uuid(),
  'marketplace_customer',
  'Public marketplace shopper; no clinical dashboard access by default'
)
ON CONFLICT (name) DO NOTHING;

-- Fixed id so services can resolve without extra config (see marketplaceSessionTenant.ts).
INSERT INTO public.tenants (
  id,
  name,
  schema,
  domain,
  tenant_type,
  is_active,
  created_at,
  updated_at
)
VALUES (
  'ffffffff-ffff-4fff-bfff-000000000001',
  'Mediloop Marketplace (session partition)',
  'marketplace_session_partition',
  'marketplace-session.internal',
  'marketplace_platform',
  true,
  now(),
  now()
)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  CREATE SCHEMA IF NOT EXISTS marketplace_session_partition;
EXCEPTION
  WHEN duplicate_schema THEN NULL;
END $$;

COMMIT;
