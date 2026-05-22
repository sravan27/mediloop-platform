-- Migration 107: Delivery operational workspace foundation (UAT)
--
-- Links Mediloop dashboard tenants to delivery_providers rows and seeds
-- delivery workspace roles. Does not change scan-token security.
--
-- Prerequisite: migration_082 (delivery_providers). Many UAT DBs have
-- packaging/deliveries (070) but never ran 082. The bootstrap below is
-- idempotent (CREATE IF NOT EXISTS) so 107 can apply safely either way.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Bootstrap migration_082 objects when missing (scan API + workspace FK)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS delivery_providers (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name         TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active', 'suspended', 'archived')),
  metadata     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_delivery_providers_status
  ON delivery_providers (status, created_at DESC);

CREATE OR REPLACE FUNCTION trg_delivery_providers_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_delivery_providers_updated_at ON delivery_providers;
CREATE TRIGGER trg_delivery_providers_updated_at
  BEFORE UPDATE ON delivery_providers
  FOR EACH ROW
  EXECUTE FUNCTION trg_delivery_providers_updated_at();

CREATE TABLE IF NOT EXISTS delivery_provider_api_keys (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_provider_id UUID NOT NULL REFERENCES delivery_providers(id) ON DELETE CASCADE,
  name                 TEXT NOT NULL,
  api_key_hash         TEXT NOT NULL,
  status               TEXT NOT NULL DEFAULT 'active'
                         CHECK (status IN ('active', 'revoked')),
  revoked_at           TIMESTAMPTZ NULL,
  last_used_at         TIMESTAMPTZ NULL,
  expires_at           TIMESTAMPTZ NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_delivery_provider_api_keys_hash_unique
  ON delivery_provider_api_keys (api_key_hash);

CREATE INDEX IF NOT EXISTS idx_delivery_provider_api_keys_provider
  ON delivery_provider_api_keys (delivery_provider_id, status, created_at DESC);

CREATE OR REPLACE FUNCTION trg_delivery_provider_api_keys_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_delivery_provider_api_keys_updated_at
  ON delivery_provider_api_keys;
CREATE TRIGGER trg_delivery_provider_api_keys_updated_at
  BEFORE UPDATE ON delivery_provider_api_keys
  FOR EACH ROW
  EXECUTE FUNCTION trg_delivery_provider_api_keys_updated_at();

COMMENT ON COLUMN public.tenants.tenant_type IS
  'personal_health | clinic | doctor_cabinet | hospital | pharmacy | supplier | delivery_partner | lab (future); NULL = legacy/unset';

-- ---------------------------------------------------------------------------
-- delivery_provider_tenants: 1:1 extension for tenant_type = delivery_partner
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS delivery_provider_tenants (
  tenant_id              UUID PRIMARY KEY
                         REFERENCES public.tenants(id) ON DELETE CASCADE,
  delivery_provider_id   UUID NOT NULL
                         REFERENCES delivery_providers(id) ON DELETE RESTRICT,
  status                 TEXT NOT NULL DEFAULT 'pending'
                         CHECK (status IN ('pending', 'active', 'suspended')),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_delivery_provider_tenants_provider
  ON delivery_provider_tenants (delivery_provider_id, status);

COMMENT ON TABLE delivery_provider_tenants IS
  'Dashboard workspace for courier companies; maps tenant_id to delivery_providers.id.';

-- ---------------------------------------------------------------------------
-- Delivery workspace roles (dashboard shell)
-- ---------------------------------------------------------------------------
INSERT INTO public.roles (name, description, has_dashboard, dashboard_route)
VALUES
  (
    'delivery_admin',
    'Delivery partner workspace administrator',
    TRUE,
    '/delivery/orders'
  ),
  (
    'delivery_dispatcher',
    'Delivery dispatcher — assign routes and handle exceptions',
    TRUE,
    '/delivery/orders'
  ),
  (
    'delivery_courier',
    'Delivery courier — pickup and handover via scan',
    TRUE,
    '/delivery/orders'
  )
ON CONFLICT (name) DO UPDATE SET
  description = EXCLUDED.description,
  has_dashboard = EXCLUDED.has_dashboard,
  dashboard_route = EXCLUDED.dashboard_route;

COMMIT;
