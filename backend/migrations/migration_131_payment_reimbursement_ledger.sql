-- ===========================================================================
-- migration_131_payment_reimbursement_ledger.sql
-- PR 5 — Double-billing ledger: Stripe patient amount + CNS claimed amount
-- must not exceed order total.
-- ===========================================================================

CREATE TABLE IF NOT EXISTS public.payment_reimbursement_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.pharmacy_orders(id) ON DELETE CASCADE,
  prescription_id UUID NOT NULL REFERENCES public.prescriptions(id) ON DELETE CASCADE,
  stripe_payment_intent_id TEXT,
  stripe_checkout_session_id TEXT,
  claim_reference TEXT,
  total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
  stripe_patient_amount NUMERIC(12, 2) NOT NULL CHECK (stripe_patient_amount >= 0),
  cns_claimed_amount NUMERIC(12, 2) NOT NULL CHECK (cns_claimed_amount >= 0),
  covered_amount NUMERIC(12, 2) NOT NULL CHECK (covered_amount >= 0),
  patient_due_amount NUMERIC(12, 2) NOT NULL CHECK (patient_due_amount >= 0),
  status TEXT NOT NULL DEFAULT 'checkout_pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT payment_reimbursement_ledger_status_check CHECK (
    status IN (
      'checkout_pending',
      'checkout_paid',
      'claim_submitted',
      'claim_accepted',
      'claim_rejected',
      'manual_review_required',
      'cancelled'
    )
  ),
  CONSTRAINT payment_reimbursement_ledger_no_double_billing CHECK (
    stripe_patient_amount + cns_claimed_amount <= total_amount + 0.01
  )
);

CREATE INDEX IF NOT EXISTS idx_payment_reimbursement_ledger_order
  ON public.payment_reimbursement_ledger (order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_reimbursement_ledger_prescription
  ON public.payment_reimbursement_ledger (prescription_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_reimbursement_ledger_claim_ref
  ON public.payment_reimbursement_ledger (claim_reference)
  WHERE claim_reference IS NOT NULL;

COMMENT ON TABLE public.payment_reimbursement_ledger IS
  'PR5 — per-order split between Stripe patient co-pay and CNS claimed amounts.';

CREATE OR REPLACE FUNCTION trg_payment_reimbursement_ledger_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_payment_reimbursement_ledger_updated_at
  ON public.payment_reimbursement_ledger;
CREATE TRIGGER trg_payment_reimbursement_ledger_updated_at
  BEFORE UPDATE ON public.payment_reimbursement_ledger
  FOR EACH ROW
  EXECUTE FUNCTION trg_payment_reimbursement_ledger_updated_at();
