-- Migration 064: Pharmacy Prescription Inbox
--
-- The pharmacy's "new prescriptions" view. One row per (prescription, pharmacy)
-- pair so a prescription can be sent to multiple pharmacies (e.g. for partial
-- fulfilment / transfer-remaining flows in spec 07).
--
-- `sent_by_user_id` is the actor who pushed the prescription to this pharmacy
-- (the prescriber on initial send, the patient on transfer-remaining).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS pharmacy_prescription_inbox (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id     UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  pharmacy_tenant_id  UUID NOT NULL,
  sent_by_user_id     UUID NOT NULL,

  status              TEXT NOT NULL DEFAULT 'new'
                       CHECK (status IN (
                         'new',
                         'viewed',
                         'preparing',
                         'waiting_patient_choice',
                         'partially_fulfilled',
                         'fulfilled',
                         'cancelled',
                         'transferred'
                       )),

  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  viewed_at           TIMESTAMPTZ NULL,

  UNIQUE (prescription_id, pharmacy_tenant_id)
);

CREATE INDEX IF NOT EXISTS idx_pharmacy_prescription_inbox_pharmacy_status
  ON pharmacy_prescription_inbox (pharmacy_tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pharmacy_prescription_inbox_prescription
  ON pharmacy_prescription_inbox (prescription_id);
