-- Migration 091: B2B supplier catalogue (Track A P4)
--
-- Wholesaler product rows scoped to supplier_tenants. B2B visibility only;
-- not public marketplace listings.

BEGIN;

CREATE TABLE IF NOT EXISTS b2b_supplier_products (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_tenant_id      UUID NOT NULL
                          REFERENCES supplier_tenants(tenant_id) ON DELETE CASCADE,
  medication_catalog_id   UUID NULL
                          REFERENCES medication_catalog(id) ON DELETE SET NULL,
  supplier_sku            TEXT NOT NULL,
  display_name            TEXT NOT NULL,
  description             TEXT NULL,
  unit_price              NUMERIC(12, 4) NOT NULL
                          CHECK (unit_price >= 0),
  currency                CHAR(3) NOT NULL DEFAULT 'EUR',
  minimum_order_quantity  INT NOT NULL DEFAULT 1
                          CHECK (minimum_order_quantity >= 1),
  pack_size               INT NOT NULL DEFAULT 1
                          CHECK (pack_size >= 1),
  availability_status     TEXT NOT NULL DEFAULT 'available'
                          CHECK (availability_status IN (
                            'available',
                            'limited',
                            'out_of_stock',
                            'discontinued'
                          )),
  regulatory_type         TEXT NOT NULL,
  visibility              TEXT NOT NULL DEFAULT 'b2b_supplier_catalogue'
                          CHECK (visibility = 'b2b_supplier_catalogue'),
  status                  TEXT NOT NULL DEFAULT 'draft'
                          CHECK (status IN (
                            'draft',
                            'active',
                            'suspended',
                            'discontinued'
                          )),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (supplier_tenant_id, supplier_sku)
);

CREATE INDEX IF NOT EXISTS idx_b2b_supplier_products_supplier_status
  ON b2b_supplier_products (supplier_tenant_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_b2b_supplier_products_supplier_sku
  ON b2b_supplier_products (supplier_tenant_id, supplier_sku);

COMMENT ON TABLE b2b_supplier_products IS
  'B2B wholesaler catalogue SKUs; visibility locked to b2b_supplier_catalogue (not public marketplace).';
COMMENT ON COLUMN b2b_supplier_products.visibility IS
  'Always b2b_supplier_catalogue in Track A — prevents accidental public marketplace exposure.';
COMMENT ON COLUMN b2b_supplier_products.regulatory_type IS
  'ProductRegulationType (ecommerce compliance); Rx classes are B2B reference only.';

COMMIT;
