-- Migration 070: Deliveries
--
-- Logistics proof object. Distinct from `packages` because a single package
-- may go through multiple delivery attempts (failed → retried).
--
-- CRITICAL SECURITY DESIGN (spec 08_packaging_shipping_delivery_qr):
--
--   1. We store ONLY `delivery_verification_token_hash`, never the raw token.
--      The raw opaque token lives inside the QR PNG (stored separately as
--      delivery_qr_file_id in R2) and is shown once to the patient/recipient.
--   2. The QR's token is NEVER the official prescription QR. It maps server-
--      side to this delivery row only — it does not encode patient name,
--      address, prescription id, or medication details.
--   3. The token is single-use: completing or failing a delivery flips status
--      and a separate "DeliveryTokenExpiryJob" (Phase 4) periodically purges
--      hashes for completed deliveries to limit blast radius.
--
-- Other columns:
--   - delivery_provider_id is NULL until a provider is assigned.
--   - recipient_type='trusted_person' means a non-patient received the package
--     under prior patient consent; recipient_name is recorded for audit.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS deliveries (
  id                                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id                           UUID NOT NULL REFERENCES pharmacy_orders(id) ON DELETE CASCADE,
  package_id                         UUID NOT NULL REFERENCES packages(id) ON DELETE CASCADE,

  delivery_provider_id               UUID NULL,

  status                             TEXT NOT NULL DEFAULT 'pending_assignment'
                                       CHECK (status IN (
                                         'pending_assignment',
                                         'assigned',
                                         'picked_up',
                                         'in_transit',
                                         'delivered',
                                         'failed',
                                         'returned_to_pharmacy'
                                       )),

  -- Hash of the opaque delivery token. SHA-256 hex = 64 chars; we leave room
  -- for future longer hashes by sizing as TEXT.
  delivery_verification_token_hash   TEXT NOT NULL,
  -- One-shot enforcement on the application side; the DB also expires hashes
  -- via DeliveryTokenExpiryJob.
  token_expires_at                   TIMESTAMPTZ NOT NULL,

  delivery_qr_file_id                UUID NULL,

  recipient_type                     TEXT NOT NULL DEFAULT 'patient'
                                       CHECK (recipient_type IN ('patient', 'trusted_person')),
  recipient_name                     TEXT NULL,
  recipient_verified_at              TIMESTAMPTZ NULL,

  picked_up_at                       TIMESTAMPTZ NULL,
  delivered_at                       TIMESTAMPTZ NULL,
  failed_at                          TIMESTAMPTZ NULL,
  failure_reason                     TEXT NULL
                                       CHECK (failure_reason IS NULL OR failure_reason IN (
                                         'patient_absent',
                                         'qr_missing',
                                         'address_issue',
                                         'package_damaged',
                                         'refused',
                                         'other'
                                       )),

  -- Free-form metadata: provider tracking refs, last-known geo, etc.
  metadata                           JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_at                         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Token-hash lookup is the hot path during driver scan.
CREATE UNIQUE INDEX IF NOT EXISTS idx_deliveries_token_hash_unique
  ON deliveries (delivery_verification_token_hash);

CREATE INDEX IF NOT EXISTS idx_deliveries_order
  ON deliveries (order_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_status
  ON deliveries (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deliveries_provider
  ON deliveries (delivery_provider_id, status)
  WHERE delivery_provider_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_deliveries_pending_token_expiry
  ON deliveries (token_expires_at)
  WHERE status IN ('pending_assignment', 'assigned', 'picked_up', 'in_transit');

CREATE OR REPLACE FUNCTION trg_deliveries_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_deliveries_updated_at ON deliveries;
CREATE TRIGGER trg_deliveries_updated_at
  BEFORE UPDATE ON deliveries
  FOR EACH ROW
  EXECUTE FUNCTION trg_deliveries_updated_at();

-- Log every QR scan attempt (Phase 4 will populate; useful for fraud detection
-- and rate limiting per spec 10_security_compliance).
CREATE TABLE IF NOT EXISTS delivery_qr_scan_attempts (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id              UUID NULL REFERENCES deliveries(id) ON DELETE SET NULL,

  -- Hash of the scanned token regardless of whether it matched anything.
  -- Storing the hash (not raw) keeps the table safe even with broader access.
  scanned_token_hash       TEXT NOT NULL,

  outcome                  TEXT NOT NULL
                            CHECK (outcome IN ('valid', 'invalid', 'expired', 'already_used', 'rate_limited')),

  delivery_provider_id     UUID NULL,
  driver_external_id       TEXT NULL,
  ip_address               INET NULL,
  user_agent               TEXT NULL,
  geo_lat                  NUMERIC(9, 6) NULL,
  geo_lng                  NUMERIC(9, 6) NULL,

  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_delivery_qr_scan_attempts_delivery
  ON delivery_qr_scan_attempts (delivery_id, created_at DESC)
  WHERE delivery_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_delivery_qr_scan_attempts_outcome
  ON delivery_qr_scan_attempts (outcome, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_delivery_qr_scan_attempts_token
  ON delivery_qr_scan_attempts (scanned_token_hash, created_at DESC);
