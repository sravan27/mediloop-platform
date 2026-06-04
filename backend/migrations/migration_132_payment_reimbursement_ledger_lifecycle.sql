-- ===========================================================================
-- migration_132_payment_reimbursement_ledger_lifecycle.sql
-- PR 6 — Extend payment_reimbursement_ledger statuses for refund/chargeback/claim lifecycle.
-- ===========================================================================

-- Map PR5 statuses to PR6 vocabulary before tightening the CHECK constraint.
UPDATE public.payment_reimbursement_ledger
   SET status = 'payment_paid'
 WHERE status = 'checkout_paid';

UPDATE public.payment_reimbursement_ledger
   SET status = 'claim_pending'
 WHERE status = 'claim_submitted';

UPDATE public.payment_reimbursement_ledger
   SET status = 'claim_cancelled'
 WHERE status = 'cancelled';

ALTER TABLE public.payment_reimbursement_ledger
  DROP CONSTRAINT IF EXISTS payment_reimbursement_ledger_status_check;

ALTER TABLE public.payment_reimbursement_ledger
  ADD CONSTRAINT payment_reimbursement_ledger_status_check CHECK (
    status IN (
      'checkout_pending',
      'payment_paid',
      'payment_failed',
      'payment_expired',
      'payment_refunded',
      'chargeback_open',
      'claim_pending',
      'claim_accepted',
      'claim_rejected',
      'claim_partially_accepted',
      'claim_cancelled',
      'claim_corrected',
      'manual_review_required'
    )
  );

COMMENT ON COLUMN public.payment_reimbursement_ledger.status IS
  'PR6 lifecycle — see docs/architecture/pr-6-refunds-chargebacks-claim-correction.md';
