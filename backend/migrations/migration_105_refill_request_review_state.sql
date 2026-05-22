-- Migration 105: Persist doctor refill review workflow on refill_requests.
-- Complements lifecycle `status` (pending_doctor_approval ΓåÆ approved/ΓÇª) with
-- prescriber review markers (follow-up, manual review, internal note).

ALTER TABLE refill_requests
  ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (review_status IN (
      'pending_review',
      'follow_up_requested',
      'manual_review_required',
      'approved',
      'rejected'
    )),
  ADD COLUMN IF NOT EXISTS review_note TEXT NULL,
  ADD COLUMN IF NOT EXISTS reviewed_by_user_id UUID NULL,
  ADD COLUMN IF NOT EXISTS reviewed_by_membership_id UUID NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS follow_up_requested_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS manual_review_required_at TIMESTAMPTZ NULL;

COMMENT ON COLUMN refill_requests.review_status IS
  'Doctor review workflow overlay while status is pending_doctor_approval; mirrors terminal status on approve/reject.';
COMMENT ON COLUMN refill_requests.review_note IS
  'Internal prescriber note ΓÇö not patient-visible by default.';

CREATE INDEX IF NOT EXISTS idx_refill_requests_review_status
  ON refill_requests (review_status)
  WHERE status = 'pending_doctor_approval';

UPDATE refill_requests
   SET review_status = 'approved'
 WHERE status IN ('approved', 'sent_to_pharmacy', 'fulfilled')
   AND review_status = 'pending_review';

UPDATE refill_requests
   SET review_status = 'rejected'
 WHERE status = 'rejected'
   AND review_status = 'pending_review';

UPDATE refill_requests
   SET review_status = 'pending_review'
 WHERE status = 'pending_doctor_approval'
   AND review_status NOT IN (
     'pending_review',
     'follow_up_requested',
     'manual_review_required'
   );
