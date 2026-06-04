-- ===========================================================================
-- migration_133_payment_reconciliation_view.sql
-- PR 7 — Read-only reconciliation view + optional daily snapshot table.
-- ===========================================================================

CREATE OR REPLACE VIEW public.payment_reconciliation_report_v AS
WITH latest_ledger AS (
  SELECT DISTINCT ON (order_id)
    id,
    order_id,
    prescription_id,
    stripe_payment_intent_id,
    stripe_checkout_session_id,
    claim_reference,
    total_amount,
    stripe_patient_amount,
    cns_claimed_amount,
    covered_amount,
    patient_due_amount,
    status,
    created_at,
    updated_at
  FROM public.payment_reimbursement_ledger
  ORDER BY order_id, created_at DESC
),
latest_payment AS (
  SELECT DISTINCT ON (order_id)
    id,
    order_id,
    status,
    provider,
    provider_record_id,
    amount,
    refunded_amount,
    refunded_at,
    succeeded_at,
    failed_at,
    cancelled_at,
    metadata,
    created_at,
    updated_at
  FROM public.payment_provider_records
  WHERE order_id IS NOT NULL
  ORDER BY order_id, created_at DESC
)
SELECT
  o.id::text AS order_id,
  l.prescription_id::text AS prescription_id,
  o.pharmacy_tenant_id::text AS pharmacy_tenant_id,
  o.patient_id::text AS patient_id,
  l.total_amount,
  l.stripe_patient_amount,
  l.cns_claimed_amount,
  l.covered_amount,
  l.patient_due_amount,
  l.status AS ledger_status,
  p.status AS payment_provider_status,
  l.stripe_checkout_session_id,
  COALESCE(
    l.stripe_payment_intent_id,
    p.metadata->>'paymentIntentId'
  ) AS stripe_payment_intent_id,
  l.claim_reference,
  p.refunded_amount,
  p.refunded_at,
  p.provider AS payment_provider,
  p.provider_record_id,
  o.status AS order_status,
  l.created_at AS ledger_created_at,
  l.updated_at AS ledger_updated_at,
  p.succeeded_at AS payment_succeeded_at,
  p.updated_at AS payment_updated_at
FROM latest_ledger l
INNER JOIN public.pharmacy_orders o ON o.id = l.order_id
LEFT JOIN latest_payment p ON p.order_id = l.order_id;

COMMENT ON VIEW public.payment_reconciliation_report_v IS
  'PR7 read-only join of latest ledger row, latest payment record, and pharmacy order.';

CREATE TABLE IF NOT EXISTS public.payment_reconciliation_daily_snapshots (
  snapshot_date DATE PRIMARY KEY,
  total_rows INTEGER NOT NULL CHECK (total_rows >= 0),
  unresolved_rows INTEGER NOT NULL CHECK (unresolved_rows >= 0),
  manual_review_rows INTEGER NOT NULL CHECK (manual_review_rows >= 0),
  totals JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.payment_reconciliation_daily_snapshots IS
  'PR7 nightly aggregate snapshot for finance dashboards (row detail stays in the view).';
