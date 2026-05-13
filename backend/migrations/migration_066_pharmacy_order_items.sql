-- Migration 066: Pharmacy Order Items
--
-- The pharmacist's actual selections for fulfilment. Distinct from
-- prescription_items because:
--   - `is_generic_substitution` records the dispensing decision.
--   - `dispensed_medication_code` may differ from the prescribed one.
--   - `stock_item_id` links to the specific pharmacy_stock_items lot.
--
-- Now that pharmacy_orders exists (migration_065), we can also back-fill the
-- prescription_item_fulfilment_status.last_order_id FK constraint that we
-- deliberately left as plain UUID NULL in migration_061.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS pharmacy_order_items (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id                    UUID NOT NULL REFERENCES pharmacy_orders(id) ON DELETE CASCADE,
  prescription_item_id        UUID NOT NULL REFERENCES prescription_items(id),
  stock_item_id               UUID NULL REFERENCES pharmacy_stock_items(id),

  dispensed_medication_code   TEXT NOT NULL,
  dispensed_medication_name   TEXT NOT NULL,
  is_generic_substitution     BOOLEAN NOT NULL DEFAULT FALSE,

  quantity                    NUMERIC(12, 2) NOT NULL CHECK (quantity > 0),
  unit_price                  NUMERIC(12, 2) NULL,
  reimbursement_rate          NUMERIC(5, 2) NULL,

  status                      TEXT NOT NULL DEFAULT 'selected'
                                CHECK (status IN (
                                  'selected',
                                  'unavailable',
                                  'ordered_from_supplier',
                                  'substituted',
                                  'cancelled',
                                  'dispensed'
                                )),
  unavailable_reason          TEXT NULL,

  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pharmacy_order_items_order
  ON pharmacy_order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_pharmacy_order_items_prescription_item
  ON pharmacy_order_items (prescription_item_id);
CREATE INDEX IF NOT EXISTS idx_pharmacy_order_items_stock
  ON pharmacy_order_items (stock_item_id)
  WHERE stock_item_id IS NOT NULL;

-- Back-fill the FK we left open in migration_061. We attempt the constraint
-- but tolerate "already exists" so this migration is idempotent.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'prescription_item_fulfilment_status_last_order_fk'
  ) THEN
    ALTER TABLE prescription_item_fulfilment_status
      ADD CONSTRAINT prescription_item_fulfilment_status_last_order_fk
      FOREIGN KEY (last_order_id) REFERENCES pharmacy_orders(id);
  END IF;
END$$;

-- Back-fill the FK for stock_movements.related_order_id (deferred from
-- migration_063).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'stock_movements_related_order_fk'
  ) THEN
    ALTER TABLE stock_movements
      ADD CONSTRAINT stock_movements_related_order_fk
      FOREIGN KEY (related_order_id) REFERENCES pharmacy_orders(id);
  END IF;
END$$;
