-- Migration 122: Pharmacy shortage transfer requests (PR3 — patient-confirmed transfer)
--
-- Patient explicitly confirms transfer of remaining items to a selected
-- Mediloop pharmacy. Minimum necessary data shared only after confirmation.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS pharmacy_shortage_transfer_requests (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shortage_notification_id    UUID NOT NULL
                                REFERENCES pharmacy_shortage_notifications(id) ON DELETE CASCADE,
  prescription_id             UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  source_pharmacy_tenant_id   UUID NOT NULL,
  target_pharmacy_tenant_id   UUID NOT NULL,
  patient_user_id             UUID NOT NULL,
  target_inbox_id             UUID NULL
                                REFERENCES pharmacy_prescription_inbox(id) ON DELETE SET NULL,
  status                      TEXT NOT NULL DEFAULT 'confirmed_by_patient'
                                CHECK (status IN (
                                  'pending_patient_confirmation',
                                  'confirmed_by_patient',
                                  'sent_to_target_pharmacy',
                                  'accepted_by_target_pharmacy',
                                  'rejected_by_target_pharmacy',
                                  'cancelled',
                                  'expired'
                                )),
  transfer_scope              TEXT NOT NULL DEFAULT 'remaining_items_only'
                                CHECK (transfer_scope IN ('remaining_items_only')),
  match_type                  TEXT NULL
                                CHECK (match_type IS NULL OR match_type IN (
                                  'all_items_available',
                                  'partial_items_available',
                                  'unknown_stock'
                                )),
  distance_km                   NUMERIC(8, 2) NULL,
  patient_confirmed_at          TIMESTAMPTZ NULL,
  sent_to_target_at             TIMESTAMPTZ NULL,
  target_response_at            TIMESTAMPTZ NULL,
  target_rejection_reason       TEXT NULL,
  created_by_user_id            UUID NULL,
  created_at                    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pharmacy_shortage_transfer_request_items (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_request_id     UUID NOT NULL
                            REFERENCES pharmacy_shortage_transfer_requests(id) ON DELETE CASCADE,
  prescription_item_id    UUID NOT NULL REFERENCES prescription_items(id) ON DELETE CASCADE,
  requested_quantity      NUMERIC(12, 2) NULL,
  reason                  TEXT NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (transfer_request_id, prescription_item_id)
);

CREATE INDEX IF NOT EXISTS idx_pharmacy_shortage_transfer_requests_target
  ON pharmacy_shortage_transfer_requests (target_pharmacy_tenant_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pharmacy_shortage_transfer_requests_source
  ON pharmacy_shortage_transfer_requests (source_pharmacy_tenant_id, prescription_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pharmacy_shortage_transfer_requests_patient
  ON pharmacy_shortage_transfer_requests (patient_user_id, shortage_notification_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_pharmacy_shortage_transfer_requests_active_notification
  ON pharmacy_shortage_transfer_requests (shortage_notification_id)
  WHERE status IN (
    'confirmed_by_patient',
    'sent_to_target_pharmacy',
    'accepted_by_target_pharmacy'
  );

ALTER TABLE pharmacy_prescription_inbox
  ADD COLUMN IF NOT EXISTS inbox_source TEXT NOT NULL DEFAULT 'patient_routing'
    CHECK (inbox_source IN ('patient_routing', 'refill', 'shortage_transfer'));

ALTER TABLE pharmacy_prescription_inbox
  ADD COLUMN IF NOT EXISTS shortage_transfer_request_id UUID NULL
    REFERENCES pharmacy_shortage_transfer_requests(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_pharmacy_inbox_transfer_request
  ON pharmacy_prescription_inbox (shortage_transfer_request_id)
  WHERE shortage_transfer_request_id IS NOT NULL;

COMMENT ON TABLE pharmacy_shortage_transfer_requests IS
  'Patient-confirmed transfer of remaining prescription items to another Mediloop pharmacy (PR3).';
