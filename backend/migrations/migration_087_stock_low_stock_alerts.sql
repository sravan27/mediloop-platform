-- Migration 087: Stock low-stock alert cursor (notification dedupe)
--
-- Tracks an unresolved low-stock condition per stock item so sweeps and
-- adjustment hooks emit at most one notification cycle until stock recovers
-- or the alert is cleared.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS stock_low_stock_alerts (
  stock_item_id           UUID PRIMARY KEY
                            REFERENCES pharmacy_stock_items(id) ON DELETE CASCADE,
  pharmacy_tenant_id      UUID NOT NULL,
  active                  BOOLEAN NOT NULL DEFAULT true,
  reorder_proposal_id     UUID NULL REFERENCES reorder_proposals(id),
  first_detected_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_notified_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  cleared_at              TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_stock_low_stock_alerts_pharmacy_active
  ON stock_low_stock_alerts (pharmacy_tenant_id, active)
  WHERE active = true;
