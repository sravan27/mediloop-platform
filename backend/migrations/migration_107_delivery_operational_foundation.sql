-- Migration 107: Delivery operational workspace foundation (UAT)
--
-- Links Mediloop dashboard tenants to delivery_providers rows and seeds
-- delivery workspace roles. Does not change scan-token security.

BEGIN;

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
