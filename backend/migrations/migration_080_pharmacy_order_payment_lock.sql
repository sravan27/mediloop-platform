-- ===========================================================================
-- migration_080_pharmacy_order_payment_lock.sql
--
-- Phase 2 PR 6a — lock order for payment + first Stripe session.
--
-- Adds the columns / indexes needed to model the "pharmacist locks
-- the basket and asks the patient to pay" handoff on top of the
-- existing pharmacy_orders + payment_provider_records tables:
--
--   1. `pharmacy_orders.locked_for_payment_at`
--      Stamped exactly when the pharmacist transitions the order
--      from `draft` to `awaiting_payment`. Distinct from
--      `assembled_at` (which advances on every basket save) and
--      from `updated_at` (rewritten by the trigger on any column
--      change). Reading this column answers: "when did the order
--      stop being editable and become a payment request?".
--
--   2. `pharmacy_orders.locked_by_membership_id`
--      Acting pharmacist membership at lock time (Option C).
--      Distinct from `assembled_by_membership_id` (#33) because the
--      pharmacist who composed the basket may differ from the one
--      who locked it for payment.
--
--   3. Partial UNIQUE index on `payment_provider_records (order_id)`
--      with `WHERE status IN ('requires_action', 'pending',
--      'authorized')`.
--      This enforces the agreed business rule: at most ONE OPEN
--      payment session per pharmacy_order at a time. Settled
--      sessions (`succeeded` / `failed` / `cancelled` / `refunded`
--      / `partially_refunded`) drop out of the index, which lets
--      the patient renew the session by cancelling the old row
--      and inserting a new pending one — see
--      `OrderPaymentService.renewPaymentSession`.
--
--   4. Partial UNIQUE on (provider, provider_record_id) is already
--      a hard UNIQUE in migration_075, so no change there.
--
-- All changes are additive / idempotent. Re-runs are no-ops.
-- ===========================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- pharmacy_orders — lock timestamps
-- ---------------------------------------------------------------------------

ALTER TABLE pharmacy_orders
  ADD COLUMN IF NOT EXISTS locked_for_payment_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS locked_by_membership_id UUID NULL;

COMMENT ON COLUMN pharmacy_orders.locked_for_payment_at IS
  'Set when pharmacist transitions draft -> awaiting_payment. Null '
  'while the basket is still mutable. Together with status this is '
  'the canonical answer to "is the order frozen for payment?".';

COMMENT ON COLUMN pharmacy_orders.locked_by_membership_id IS
  'Acting pharmacist membership at lock time. May differ from '
  'assembled_by_membership_id when a colleague locked an order '
  'composed by someone else.';

CREATE INDEX IF NOT EXISTS idx_pharmacy_orders_locked_for_payment_at
  ON pharmacy_orders (pharmacy_tenant_id, locked_for_payment_at DESC)
  WHERE locked_for_payment_at IS NOT NULL;

-- ---------------------------------------------------------------------------
-- payment_provider_records — at most one OPEN session per order
-- ---------------------------------------------------------------------------

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_records_open_session_per_order
  ON payment_provider_records (order_id)
  WHERE order_id IS NOT NULL
    AND status IN ('requires_action', 'pending', 'authorized');

COMMENT ON INDEX idx_payment_records_open_session_per_order IS
  'Enforces "at most one open payment session per pharmacy_order". '
  'Drives renewal idempotency in OrderPaymentService: the patient '
  'cancels the current row (drops it out of the index), then a new '
  'pending row can be inserted. A concurrent lock-for-payment hits '
  'unique_violation (SQLSTATE 23505) -> 409 concurrent_payment_request.';

COMMIT;
