-- Migration 061: Prescription Item Fulfilment Status
--
-- Tracks, per prescription line, how much has been dispensed across one or
-- more pharmacy orders. Enables the spec's "partial fulfilment + transfer
-- remaining items to another pharmacy" flow (07_order_preparation_and_substitution).
--
-- Invariant: exactly one row per prescription_item (enforced by UNIQUE).
-- Updates happen in the same transaction as pharmacy_order_item INSERTs in
-- future PRs.
--
-- `last_order_id` will be FK-referenced once pharmacy_orders exists (next PR);
-- kept as UUID NULL here so this migration can be applied independently.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS prescription_item_fulfilment_status (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_item_id  UUID NOT NULL REFERENCES prescription_items(id) ON DELETE CASCADE,

  fulfilled_quantity    NUMERIC(12, 2) NOT NULL DEFAULT 0
                          CHECK (fulfilled_quantity >= 0),
  remaining_quantity    NUMERIC(12, 2) NOT NULL
                          CHECK (remaining_quantity >= 0),

  status                TEXT NOT NULL DEFAULT 'pending'
                          CHECK (status IN (
                            'pending',
                            'selected',
                            'partially_dispensed',
                            'fully_dispensed',
                            'unavailable',
                            'transferred'
                          )),

  last_order_id         UUID NULL,

  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE (prescription_item_id)
);

CREATE INDEX IF NOT EXISTS idx_prescription_item_fulfilment_status_status
  ON prescription_item_fulfilment_status (status);
CREATE INDEX IF NOT EXISTS idx_prescription_item_fulfilment_status_last_order
  ON prescription_item_fulfilment_status (last_order_id)
  WHERE last_order_id IS NOT NULL;

CREATE OR REPLACE FUNCTION trg_prescription_item_fulfilment_status_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prescription_item_fulfilment_status_updated_at
  ON prescription_item_fulfilment_status;
CREATE TRIGGER trg_prescription_item_fulfilment_status_updated_at
  BEFORE UPDATE ON prescription_item_fulfilment_status
  FOR EACH ROW
  EXECUTE FUNCTION trg_prescription_item_fulfilment_status_updated_at();
