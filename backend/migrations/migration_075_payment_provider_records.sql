-- Migration 075: Payment Provider Records
--
-- Tracks every payment artefact returned by a third-party payment provider.
-- Stripe is the default in MVP, but the schema is provider-agnostic so we
-- can plug Mollie / Adyen / other through the same adapter interface (per
-- user decision: "implement the payment provider through an adapter
-- interface so Mollie/Adyen can be added later without changing order logic").
--
-- Why a separate table from pharmacy_orders:
--   - A pharmacy order may have multiple payment attempts (retries, refunds).
--   - Provider IDs (PaymentIntent / Session) have very different shapes; we
--     keep them in a JSONB column rather than dedicated per-provider columns.
--   - We may store provider records that don't yet have a Mediloop order
--     (e.g. checkout-started before order_id finalization). order_id is
--     therefore NULL-able.
--
-- IMPORTANT: webhook payloads are NOT persisted here (PII risk). Only the
-- shape we need for reconciliation: provider_record_id, amounts, status,
-- captured timestamps, and a refund_amount running total.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS payment_provider_records (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id                 UUID NULL REFERENCES pharmacy_orders(id) ON DELETE SET NULL,
  patient_id               UUID NULL,
  pharmacy_tenant_id       UUID NULL,

  provider                 TEXT NOT NULL
                            CHECK (provider IN ('stripe', 'mollie', 'adyen', 'other')),
  provider_record_id       TEXT NOT NULL,
  provider_record_kind     TEXT NOT NULL
                            CHECK (provider_record_kind IN (
                              'payment_intent',
                              'checkout_session',
                              'refund',
                              'charge',
                              'other'
                            )),

  status                   TEXT NOT NULL
                            CHECK (status IN (
                              'requires_action',
                              'pending',
                              'authorized',
                              'succeeded',
                              'failed',
                              'cancelled',
                              'refunded',
                              'partially_refunded'
                            )),

  amount                   NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  refunded_amount          NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
  currency_code            TEXT NOT NULL CHECK (char_length(currency_code) = 3),

  -- Slim metadata only (provider id, customer id, idempotency key etc.).
  -- Full webhook bodies must NOT be stored here.
  metadata                 JSONB NOT NULL DEFAULT '{}'::jsonb,

  authorized_at            TIMESTAMPTZ NULL,
  succeeded_at             TIMESTAMPTZ NULL,
  failed_at                TIMESTAMPTZ NULL,
  cancelled_at             TIMESTAMPTZ NULL,
  refunded_at              TIMESTAMPTZ NULL,

  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE (provider, provider_record_id)
);

CREATE INDEX IF NOT EXISTS idx_payment_records_order
  ON payment_provider_records (order_id, created_at DESC)
  WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payment_records_patient
  ON payment_provider_records (patient_id, created_at DESC)
  WHERE patient_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payment_records_status
  ON payment_provider_records (status);
CREATE INDEX IF NOT EXISTS idx_payment_records_provider_kind
  ON payment_provider_records (provider, provider_record_kind);

CREATE OR REPLACE FUNCTION trg_payment_provider_records_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_payment_provider_records_updated_at ON payment_provider_records;
CREATE TRIGGER trg_payment_provider_records_updated_at
  BEFORE UPDATE ON payment_provider_records
  FOR EACH ROW
  EXECUTE FUNCTION trg_payment_provider_records_updated_at();
