-- Migration 068: Reorder Proposals
--
-- Output of the LowStockAlertJob (Phase 3). For each low-stock item, the job
-- proposes a reorder quantity that the pharmacist can approve / amend /
-- reject. Approval flips the row to `ordered` and creates a supplier_orders
-- row downstream.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS reorder_proposals (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_tenant_id  UUID NOT NULL,
  stock_item_id       UUID NOT NULL REFERENCES pharmacy_stock_items(id) ON DELETE CASCADE,

  suggested_quantity  NUMERIC(12, 2) NOT NULL CHECK (suggested_quantity > 0),
  reason              TEXT NOT NULL,

  status              TEXT NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending', 'approved', 'rejected', 'ordered')),

  approved_by_user_id UUID NULL,
  approved_at         TIMESTAMPTZ NULL,
  rejected_at         TIMESTAMPTZ NULL,
  rejection_reason    TEXT NULL,
  resulting_supplier_order_id UUID NULL REFERENCES supplier_orders(id),

  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reorder_proposals_pharmacy_status
  ON reorder_proposals (pharmacy_tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reorder_proposals_stock_item
  ON reorder_proposals (stock_item_id);
