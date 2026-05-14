-- Migration 069: Packages
--
-- The physical parcel handed off from a pharmacy to a delivery provider.
-- One pharmacy_order can produce multiple packages (e.g. cold-chain item in
-- a separate insulated box). `package_reference` is the pharmacist-facing
-- human ID printed on the label (NOT the secure delivery QR token).
--
-- Spec ref: 08_packaging_shipping_delivery_qr.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS packages (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id                 UUID NOT NULL REFERENCES pharmacy_orders(id) ON DELETE CASCADE,
  pharmacy_tenant_id       UUID NOT NULL,

  -- Human-readable label (e.g. PKG-2026-00001). Globally unique so labels
  -- don't collide across pharmacies.
  package_reference        TEXT NOT NULL UNIQUE,

  status                   TEXT NOT NULL DEFAULT 'created'
                            CHECK (status IN (
                              'created',
                              'items_verified',
                              'sealed',
                              'picked_up',
                              'delivered',
                              'returned'
                            )),

  packed_by_user_id        UUID NULL,
  sealed_at                TIMESTAMPTZ NULL,
  tamper_evident_seal_code TEXT NULL,

  temperature_requirement  TEXT NOT NULL DEFAULT 'none'
                            CHECK (temperature_requirement IN
                              ('room_temperature', 'cold_chain', 'frozen', 'none')),

  -- JSONB for free-form package metadata (weight, dims, handling, etc).
  metadata                 JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_packages_order
  ON packages (order_id);
CREATE INDEX IF NOT EXISTS idx_packages_pharmacy_status
  ON packages (pharmacy_tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_packages_sealed
  ON packages (sealed_at)
  WHERE sealed_at IS NOT NULL;

CREATE OR REPLACE FUNCTION trg_packages_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_packages_updated_at ON packages;
CREATE TRIGGER trg_packages_updated_at
  BEFORE UPDATE ON packages
  FOR EACH ROW
  EXECUTE FUNCTION trg_packages_updated_at();
