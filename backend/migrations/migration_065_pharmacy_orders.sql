-- Migration 065: Pharmacy Orders
--
-- The commercial / logistics object generated from a prescription. A single
-- prescription can produce multiple pharmacy_orders (partial fulfilment;
-- transfer-remaining to another pharmacy) — see spec 07 and the
-- prescription_item_fulfilment_status table from PR 2.
--
-- refill_request_id will FK-link to refill_requests once that table exists
-- in PR 5; we declare the column now to keep all-table-references upfront.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS pharmacy_orders (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id          UUID NOT NULL REFERENCES prescriptions(id),
  refill_request_id        UUID NULL,
  -- Tenant context: `pharmacy_tenant_id` is this table's flavour of Option C
  -- `professional_tenant_id` — the tenant under which the dispensing
  -- professional (pharmacist) is acting. Kept as `pharmacy_tenant_id` because
  -- it's the domain-clearer name here.
  pharmacy_tenant_id       UUID NOT NULL,
  -- Acting pharmacist membership (Option C `created_by_membership_id`).
  -- Nullable for legacy / system-generated orders that pre-date Phase 2
  -- membership resolution.
  created_by_membership_id UUID NULL,
  patient_id               UUID NOT NULL,

  status                   TEXT NOT NULL DEFAULT 'draft'
                            CHECK (status IN (
                              'draft',
                              'awaiting_patient_confirmation',
                              'awaiting_payment',
                              'paid',
                              'preparing',
                              'packaged',
                              'ready_for_pickup',
                              'out_for_delivery',
                              'delivered',
                              'partially_delivered',
                              'cancelled'
                            )),

  partial_order_reason     TEXT NULL,
  payment_id               UUID NULL,

  -- Money amounts kept as NUMERIC(12,2) — same precision Stripe uses for
  -- minor units. We store gross / reimbursed / patient_due separately so
  -- the patient UI can show the breakdown without re-deriving.
  total_amount             NUMERIC(12, 2) NULL,
  reimbursed_amount        NUMERIC(12, 2) NULL,
  patient_due_amount       NUMERIC(12, 2) NULL,
  currency_code            TEXT NOT NULL DEFAULT 'EUR'
                            CHECK (char_length(currency_code) = 3),

  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at                  TIMESTAMPTZ NULL,
  cancelled_at             TIMESTAMPTZ NULL,
  cancellation_reason      TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_pharmacy_orders_prescription
  ON pharmacy_orders (prescription_id);
CREATE INDEX IF NOT EXISTS idx_pharmacy_orders_pharmacy_status
  ON pharmacy_orders (pharmacy_tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pharmacy_orders_patient
  ON pharmacy_orders (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pharmacy_orders_refill_request
  ON pharmacy_orders (refill_request_id)
  WHERE refill_request_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Idempotent post-CREATE adjustment for DBs that already applied an earlier
-- revision of this migration without `created_by_membership_id`.
-- ---------------------------------------------------------------------------
ALTER TABLE public.pharmacy_orders
  ADD COLUMN IF NOT EXISTS created_by_membership_id UUID NULL;

CREATE INDEX IF NOT EXISTS idx_pharmacy_orders_created_by_membership
  ON pharmacy_orders (created_by_membership_id)
  WHERE created_by_membership_id IS NOT NULL;

CREATE OR REPLACE FUNCTION trg_pharmacy_orders_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_pharmacy_orders_updated_at ON pharmacy_orders;
CREATE TRIGGER trg_pharmacy_orders_updated_at
  BEFORE UPDATE ON pharmacy_orders
  FOR EACH ROW
  EXECUTE FUNCTION trg_pharmacy_orders_updated_at();
