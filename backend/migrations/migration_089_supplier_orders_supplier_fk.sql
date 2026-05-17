-- Migration 089: Link supplier_orders.supplier_id → supplier_tenants (Track A P1)
--
-- Safe for existing rows: supplier_id remains nullable; FK is NOT VALID until
-- backfill. Orders with NULL supplier_id are unchanged (pharmacy-only flow).

BEGIN;

CREATE INDEX IF NOT EXISTS idx_supplier_orders_supplier_status
  ON supplier_orders (supplier_id, status, created_at DESC)
  WHERE supplier_id IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'supplier_orders_supplier_id_fk'
  ) THEN
    ALTER TABLE supplier_orders
      ADD CONSTRAINT supplier_orders_supplier_id_fk
      FOREIGN KEY (supplier_id) REFERENCES supplier_tenants(tenant_id)
      NOT VALID;
  END IF;
END $$;

COMMENT ON COLUMN supplier_orders.supplier_id IS
  'B2B supplier tenant id (supplier_tenants.tenant_id). NULL = not yet linked to a wholesaler.';

COMMIT;
