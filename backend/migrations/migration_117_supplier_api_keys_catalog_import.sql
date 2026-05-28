-- Migration 117: Supplier API keys + B2B catalog import metadata (brand).
--
-- API keys authenticate machine imports; hashed storage only.
-- brand supports supplier catalogue display without public marketplace linkage.

BEGIN;

CREATE TABLE IF NOT EXISTS supplier_api_keys (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_tenant_id   UUID NOT NULL
                       REFERENCES supplier_tenants(tenant_id) ON DELETE CASCADE,
  name                 TEXT NOT NULL,
  api_key_hash         TEXT NOT NULL,
  scopes               TEXT[] NOT NULL DEFAULT '{}',
  status               TEXT NOT NULL DEFAULT 'active'
                       CHECK (status IN ('active', 'revoked')),
  revoked_at           TIMESTAMPTZ NULL,
  last_used_at         TIMESTAMPTZ NULL,
  created_by_user_id   UUID NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_supplier_api_keys_hash_unique
  ON supplier_api_keys (api_key_hash);

CREATE INDEX IF NOT EXISTS idx_supplier_api_keys_tenant_status
  ON supplier_api_keys (supplier_tenant_id, status, created_at DESC);

COMMENT ON TABLE supplier_api_keys IS
  'Hashed API keys for supplier B2B catalog automation (import/read/write scopes).';

ALTER TABLE b2b_supplier_products
  ADD COLUMN IF NOT EXISTS brand TEXT NULL,
  ADD COLUMN IF NOT EXISTS content_fingerprint TEXT NULL;

COMMENT ON COLUMN b2b_supplier_products.brand IS
  'Supplier brand label for B2B catalogue browse (not public marketplace listing).';
COMMENT ON COLUMN b2b_supplier_products.content_fingerprint IS
  'SHA-256 hex of normalized import payload for idempotent skip-unchanged rows.';

COMMIT;
