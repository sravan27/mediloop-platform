-- Migration 088: Supplier tenant foundation (Track A P0)
--
-- B2B wholesaler workspace: supplier profile on public.tenants + pharmacy link table.
-- Does NOT alter supplier_orders submit/receive flow or add supplier_id FK (P1).

BEGIN;

COMMENT ON COLUMN public.tenants.tenant_type IS
  'personal_health | clinic | doctor_cabinet | hospital | pharmacy | supplier | lab (future); NULL = legacy/unset';

-- ---------------------------------------------------------------------------
-- supplier_tenants: 1:1 extension for tenant_type = supplier
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS supplier_tenants (
  tenant_id        UUID PRIMARY KEY
                   REFERENCES public.tenants(id) ON DELETE CASCADE,
  legal_name       TEXT NOT NULL,
  trading_name     TEXT NULL,
  status           TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'active', 'suspended')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_supplier_tenants_status
  ON supplier_tenants (status);

COMMENT ON TABLE supplier_tenants IS
  'B2B wholesaler profile; tenant_id matches public.tenants where tenant_type = supplier.';

-- ---------------------------------------------------------------------------
-- pharmacy_supplier_relationships: approved pharmacy buyers per supplier
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pharmacy_supplier_relationships (
  pharmacy_tenant_id     UUID NOT NULL
                         REFERENCES public.tenants(id) ON DELETE CASCADE,
  supplier_tenant_id     UUID NOT NULL
                         REFERENCES supplier_tenants(tenant_id) ON DELETE CASCADE,
  status                 TEXT NOT NULL DEFAULT 'pending'
                         CHECK (status IN ('pending', 'active', 'suspended')),
  buyer_account_code     TEXT NULL,
  requested_by_user_id   UUID NULL
                         REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by_user_id    UUID NULL
                         REFERENCES auth.users(id) ON DELETE SET NULL,
  requested_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_at            TIMESTAMPTZ NULL,
  suspended_at           TIMESTAMPTZ NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (pharmacy_tenant_id, supplier_tenant_id)
);

CREATE INDEX IF NOT EXISTS idx_pharmacy_supplier_rel_supplier_status
  ON pharmacy_supplier_relationships (supplier_tenant_id, status);

CREATE INDEX IF NOT EXISTS idx_pharmacy_supplier_rel_pharmacy_status
  ON pharmacy_supplier_relationships (pharmacy_tenant_id, status);

COMMENT ON TABLE pharmacy_supplier_relationships IS
  'Which pharmacies may trade with which supplier tenant (B2B, not patient marketplace).';

COMMIT;
