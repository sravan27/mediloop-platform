-- Migration 063: Stock Movements
--
-- Immutable ledger of every stock-quantity change. Together with
-- pharmacy_stock_items.quantity_available, it provides the audit history
-- needed for pharmacist accountability and reconciliation.
--
-- INSERT-only by convention. Adjustments are new "manual_adjustment" rows,
-- never UPDATEs. We don't add a hard trigger to forbid UPDATE/DELETE here
-- (admin tools may occasionally need to redact); enforcement is in the
-- application layer.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS stock_movements (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_tenant_id       UUID NOT NULL,
  stock_item_id            UUID NOT NULL REFERENCES pharmacy_stock_items(id) ON DELETE CASCADE,

  movement_type            TEXT NOT NULL
                            CHECK (movement_type IN (
                              'initial_stock',
                              'supplier_order_received',
                              'reserved_for_order',
                              'reservation_released',
                              'sold',
                              'returned',
                              'expired',
                              'damaged',
                              'manual_adjustment'
                            )),

  -- Signed delta: positive for additions, negative for removals/reservations.
  quantity_delta           NUMERIC(12, 2) NOT NULL,

  reason                   TEXT NOT NULL,

  -- Optional links (populated in later PRs once those tables exist).
  related_order_id         UUID NULL,
  related_supplier_order_id UUID NULL,

  actor_user_id            UUID NULL,
  metadata                 JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_stock_item
  ON stock_movements (stock_item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_pharmacy
  ON stock_movements (pharmacy_tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_related_order
  ON stock_movements (related_order_id)
  WHERE related_order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_stock_movements_related_supplier_order
  ON stock_movements (related_supplier_order_id)
  WHERE related_supplier_order_id IS NOT NULL;
