-- Migration 067: Supplier Orders
--
-- Pharmacy → wholesaler restocking orders. Generates "under_order" stock
-- availability tags when one or more lines reference a medication a
-- pharmacy_stock_items row is out of (or below threshold for).
--
-- We back-fill the deferred FK on stock_movements.related_supplier_order_id
-- once supplier_orders exists.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS supplier_orders (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_tenant_id       UUID NOT NULL,
  supplier_id              UUID NULL,

  status                   TEXT NOT NULL DEFAULT 'draft'
                            CHECK (status IN (
                              'draft',
                              'submitted',
                              'partially_received',
                              'received',
                              'cancelled'
                            )),

  expected_delivery_date   DATE NULL,
  created_by_user_id       UUID NOT NULL,

  notes                    TEXT NULL,

  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at             TIMESTAMPTZ NULL,
  received_at              TIMESTAMPTZ NULL,
  cancelled_at             TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_supplier_orders_pharmacy_status
  ON supplier_orders (pharmacy_tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_supplier_orders_expected_delivery
  ON supplier_orders (pharmacy_tenant_id, expected_delivery_date)
  WHERE expected_delivery_date IS NOT NULL;

CREATE TABLE IF NOT EXISTS supplier_order_items (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_order_id      UUID NOT NULL REFERENCES supplier_orders(id) ON DELETE CASCADE,

  medication_code        TEXT NOT NULL,
  medication_code_system TEXT NOT NULL
                          CHECK (medication_code_system IN
                            ('CIS', 'CIP', 'CIP13', 'ATC', 'UCD', 'LU_NATIONAL', 'internal')),
  medication_name        TEXT NOT NULL,

  quantity_ordered       NUMERIC(12, 2) NOT NULL CHECK (quantity_ordered > 0),
  quantity_received      NUMERIC(12, 2) NOT NULL DEFAULT 0
                          CHECK (quantity_received >= 0),

  unit_cost              NUMERIC(12, 2) NULL,
  expected_delivery_date DATE NULL,

  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_supplier_order_items_supplier_order
  ON supplier_order_items (supplier_order_id);
CREATE INDEX IF NOT EXISTS idx_supplier_order_items_medication
  ON supplier_order_items (medication_code, medication_code_system);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'stock_movements_related_supplier_order_fk'
  ) THEN
    ALTER TABLE stock_movements
      ADD CONSTRAINT stock_movements_related_supplier_order_fk
      FOREIGN KEY (related_supplier_order_id) REFERENCES supplier_orders(id);
  END IF;
END$$;

CREATE OR REPLACE FUNCTION trg_supplier_orders_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_supplier_orders_updated_at ON supplier_orders;
CREATE TRIGGER trg_supplier_orders_updated_at
  BEFORE UPDATE ON supplier_orders
  FOR EACH ROW
  EXECUTE FUNCTION trg_supplier_orders_updated_at();
