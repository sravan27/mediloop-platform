-- Migration 090: Supplier order acknowledge / ship lifecycle (Track A P2)
--
-- Extends supplier_orders status for wholesaler fulfilment before pharmacy receive.

BEGIN;

ALTER TABLE supplier_orders
  ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS shipment_carrier TEXT NULL,
  ADD COLUMN IF NOT EXISTS shipment_tracking_number TEXT NULL;

ALTER TABLE supplier_orders DROP CONSTRAINT IF EXISTS supplier_orders_status_check;

ALTER TABLE supplier_orders
  ADD CONSTRAINT supplier_orders_status_check
  CHECK (status IN (
    'draft',
    'submitted',
    'acknowledged',
    'shipped',
    'partially_received',
    'received',
    'cancelled'
  ));

COMMENT ON COLUMN supplier_orders.acknowledged_at IS
  'When the supplier acknowledged the purchase order.';
COMMENT ON COLUMN supplier_orders.shipped_at IS
  'When the supplier marked goods dispatched to the pharmacy.';
COMMENT ON COLUMN supplier_orders.shipment_carrier IS
  'Carrier name recorded on ship (supplier-facing operational field).';
COMMENT ON COLUMN supplier_orders.shipment_tracking_number IS
  'Tracking reference recorded on ship (supplier-facing operational field).';

COMMIT;
