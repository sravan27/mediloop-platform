-- Migration 098: Link pharmacy_stock_items to medication_catalog (optional FK).
--
-- Enables pharmacy stock creation from the national databank while keeping
-- (medication_code, medication_code_system) as the operational join key.

ALTER TABLE pharmacy_stock_items
  ADD COLUMN IF NOT EXISTS medication_catalog_id UUID NULL
    REFERENCES medication_catalog(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_pharmacy_stock_items_medication_catalog
  ON pharmacy_stock_items (medication_catalog_id)
  WHERE medication_catalog_id IS NOT NULL;

COMMENT ON COLUMN pharmacy_stock_items.medication_catalog_id IS
  'Optional link to platform medication_catalog row when stock was created or linked from the databank.';
