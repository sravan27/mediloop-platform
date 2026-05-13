-- Migration 062: Pharmacy Stock Items
--
-- Per-pharmacy inventory. One row per (pharmacy, medication, batch). The
-- (medication_code, medication_code_system) pair stays consistent with the
-- medication_catalog and prescription_items tables so joins are stable.
--
-- `quantity_available - quantity_reserved` is the true "free to allocate"
-- number; both are kept as separate columns (not a generated column) so
-- pharmacist tools can reason about reservations explicitly.
--
-- Spec ref: 06_pharmacy_stock_management.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS pharmacy_stock_items (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_tenant_id       UUID NOT NULL,

  -- Identification (matches medication_catalog coding).
  medication_code          TEXT NOT NULL,
  medication_code_system   TEXT NOT NULL
                            CHECK (medication_code_system IN
                              ('CIS', 'CIP', 'CIP13', 'ATC', 'UCD', 'LU_NATIONAL', 'internal')),
  medication_name          TEXT NOT NULL,
  active_substance         TEXT NULL,
  generic_group_code       TEXT NULL,

  -- Inventory levels.
  quantity_available       NUMERIC(12, 2) NOT NULL DEFAULT 0
                            CHECK (quantity_available >= 0),
  quantity_reserved        NUMERIC(12, 2) NOT NULL DEFAULT 0
                            CHECK (quantity_reserved >= 0),

  -- Reorder thresholds (pharmacy-configurable per item).
  reorder_threshold        NUMERIC(12, 2) NOT NULL DEFAULT 5
                            CHECK (reorder_threshold >= 0),
  reorder_quantity         NUMERIC(12, 2) NOT NULL DEFAULT 10
                            CHECK (reorder_quantity > 0),

  -- Computed-ish "what would the pharmacy see" status. Maintained by the
  -- pharmacy service in Phase 2; we keep it as a column rather than a view
  -- so the dashboard can query by status without recomputing.
  availability_status      TEXT NOT NULL DEFAULT 'in_stock'
                            CHECK (availability_status IN (
                              'in_stock',
                              'low_stock',
                              'out_of_stock',
                              'under_order',
                              'not_stocked_anymore',
                              'generic_available',
                              'requires_special_order',
                              'controlled_stock_requires_validation',
                              'unknown'
                            )),

  -- Lot-tracking + commercial.
  supplier_reference       TEXT NULL,
  expiry_date              DATE NULL,
  batch_number             TEXT NULL,
  unit_cost                NUMERIC(12, 2) NULL,
  sale_price               NUMERIC(12, 2) NULL,
  reimbursement_rate       NUMERIC(5, 2) NULL,

  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE (pharmacy_tenant_id, medication_code, medication_code_system, batch_number)
);

CREATE INDEX IF NOT EXISTS idx_pharmacy_stock_items_pharmacy_medication
  ON pharmacy_stock_items (pharmacy_tenant_id, medication_code, medication_code_system);
CREATE INDEX IF NOT EXISTS idx_pharmacy_stock_items_generic_group
  ON pharmacy_stock_items (pharmacy_tenant_id, generic_group_code)
  WHERE generic_group_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pharmacy_stock_items_low_stock
  ON pharmacy_stock_items (pharmacy_tenant_id, quantity_available, reorder_threshold);
CREATE INDEX IF NOT EXISTS idx_pharmacy_stock_items_expiry
  ON pharmacy_stock_items (pharmacy_tenant_id, expiry_date)
  WHERE expiry_date IS NOT NULL;

CREATE OR REPLACE FUNCTION trg_pharmacy_stock_items_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_pharmacy_stock_items_updated_at ON pharmacy_stock_items;
CREATE TRIGGER trg_pharmacy_stock_items_updated_at
  BEFORE UPDATE ON pharmacy_stock_items
  FOR EACH ROW
  EXECUTE FUNCTION trg_pharmacy_stock_items_updated_at();
