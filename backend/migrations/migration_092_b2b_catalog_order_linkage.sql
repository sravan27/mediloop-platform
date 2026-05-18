-- Migration 092: Link pharmacy orders and reorder proposals to B2B catalogue (Track A P5)
--
-- Nullable FKs preserve existing freeform/manual lines.

BEGIN;

ALTER TABLE supplier_order_items
  ADD COLUMN IF NOT EXISTS b2b_supplier_product_id UUID NULL
  REFERENCES b2b_supplier_products(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_supplier_order_items_b2b_product
  ON supplier_order_items (b2b_supplier_product_id)
  WHERE b2b_supplier_product_id IS NOT NULL;

COMMENT ON COLUMN supplier_order_items.b2b_supplier_product_id IS
  'Optional link to wholesaler B2B catalogue SKU; manual lines remain NULL.';

ALTER TABLE reorder_proposals
  ADD COLUMN IF NOT EXISTS b2b_supplier_product_id UUID NULL
  REFERENCES b2b_supplier_products(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_reorder_proposals_b2b_product
  ON reorder_proposals (b2b_supplier_product_id)
  WHERE b2b_supplier_product_id IS NOT NULL;

COMMENT ON COLUMN reorder_proposals.b2b_supplier_product_id IS
  'Set when low-stock detection finds a single safe B2B match; otherwise manual matching.';

COMMIT;
