-- Migration 120: Pharmacy shortage notifications (PR1 — patient fulfilment communication)
--
-- Queryable state for pharmacist → patient shortage messages and patient choices.
-- No cross-pharmacy sharing in this phase.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS pharmacy_shortage_notifications (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_tenant_id       UUID NOT NULL,
  prescription_id          UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  pharmacy_order_id        UUID NULL REFERENCES pharmacy_orders(id) ON DELETE SET NULL,
  pharmacy_order_item_id   UUID NULL REFERENCES pharmacy_order_items(id) ON DELETE SET NULL,
  prescription_item_id     UUID NOT NULL REFERENCES prescription_items(id) ON DELETE CASCADE,
  patient_user_id          UUID NOT NULL,

  status                   TEXT NOT NULL DEFAULT 'sent'
                            CHECK (status IN ('draft', 'sent', 'acknowledged', 'cancelled')),
  reason                   TEXT NOT NULL
                            CHECK (reason IN (
                              'out_of_stock',
                              'partial_stock',
                              'under_order',
                              'discontinued',
                              'unavailable',
                              'generic_available'
                            )),

  pharmacist_message       TEXT NULL,
  expected_restock_date    DATE NULL,
  patient_choice_requested BOOLEAN NOT NULL DEFAULT true,
  patient_choice           TEXT NULL
                            CHECK (patient_choice IS NULL OR patient_choice IN (
                              'wait_for_restock',
                              'accept_generic',
                              'request_other_pharmacy',
                              'cancel_item'
                            )),

  sent_at                  TIMESTAMPTZ NULL,
  acknowledged_at          TIMESTAMPTZ NULL,
  created_by_user_id       UUID NOT NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pharmacy_shortage_notifications_pharmacy_rx
  ON pharmacy_shortage_notifications (pharmacy_tenant_id, prescription_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pharmacy_shortage_notifications_patient_order
  ON pharmacy_shortage_notifications (patient_user_id, pharmacy_order_id, created_at DESC)
  WHERE pharmacy_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_pharmacy_shortage_notifications_patient_rx
  ON pharmacy_shortage_notifications (patient_user_id, prescription_id, created_at DESC);

COMMENT ON TABLE pharmacy_shortage_notifications IS
  'Pharmacist shortage communication to patient for prescription fulfilment choices (PR1).';
