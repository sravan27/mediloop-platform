-- Migration 116: Supplier catalog + procurement foundation (operational aliases support)
--
-- Extends Track A B2B tables with optional catalogue metadata and supplier delivery timestamp.
-- Reuses b2b_supplier_products (not a duplicate supplier_catalog_items table).

BEGIN;

ALTER TABLE supplier_orders
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ NULL;

COMMENT ON COLUMN supplier_orders.delivered_at IS
  'Supplier marked goods delivered to pharmacy (B2B dock). Pharmacy receive flow still uses received_at.';

ALTER TABLE b2b_supplier_products
  ADD COLUMN IF NOT EXISTS category TEXT NULL,
  ADD COLUMN IF NOT EXISTS subcategory TEXT NULL,
  ADD COLUMN IF NOT EXISTS product_type TEXT NULL
    CHECK (product_type IS NULL OR product_type IN (
      'medication', 'otc', 'parapharmacy', 'cosmetic', 'wearable',
      'medical_device', 'other'
    )),
  ADD COLUMN IF NOT EXISTS compliance_status TEXT NOT NULL DEFAULT 'eligible'
    CHECK (compliance_status IN (
      'eligible',
      'requires_review',
      'blocked_rx_public_only',
      'blocked_missing_data'
    )),
  ADD COLUMN IF NOT EXISTS ean TEXT NULL,
  ADD COLUMN IF NOT EXISTS cip13 TEXT NULL,
  ADD COLUMN IF NOT EXISTS available_quantity NUMERIC(12, 2) NULL
    CHECK (available_quantity IS NULL OR available_quantity >= 0),
  ADD COLUMN IF NOT EXISTS lead_time_days INT NULL
    CHECK (lead_time_days IS NULL OR lead_time_days >= 0),
  ADD COLUMN IF NOT EXISTS images_json JSONB NULL;

COMMENT ON COLUMN b2b_supplier_products.category IS
  'B2B catalogue grouping; not used for public patient marketplace.';
COMMENT ON COLUMN b2b_supplier_products.compliance_status IS
  'B2B compliance gate; public marketplace publication remains a separate pharmacy flow.';

COMMIT;
