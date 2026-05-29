-- Migration 121: Pharmacy shortage transfer candidates (PR2 — nearby stock finder)
--
-- Stores patient-selected candidate pharmacies after nearby stock lookup.
-- No prescription transfer or cross-pharmacy notification in this phase.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS pharmacy_shortage_transfer_candidates (
  id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shortage_notification_id     UUID NOT NULL
                                 REFERENCES pharmacy_shortage_notifications(id) ON DELETE CASCADE,
  patient_user_id              UUID NOT NULL,
  candidate_pharmacy_tenant_id UUID NOT NULL,
  match_type                   TEXT NOT NULL
                                 CHECK (match_type IN (
                                   'all_items_available',
                                   'partial_items_available',
                                   'unknown_stock'
                                 )),
  status                       TEXT NOT NULL DEFAULT 'suggested'
                                 CHECK (status IN (
                                   'suggested',
                                   'selected_by_patient',
                                   'expired'
                                 )),
  distance_km                  NUMERIC(8, 2) NULL,
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
  selected_at                  TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_pharmacy_shortage_transfer_candidates_notification
  ON pharmacy_shortage_transfer_candidates (shortage_notification_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pharmacy_shortage_transfer_candidates_patient
  ON pharmacy_shortage_transfer_candidates (patient_user_id, status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_pharmacy_shortage_transfer_candidates_selected
  ON pharmacy_shortage_transfer_candidates (shortage_notification_id)
  WHERE status = 'selected_by_patient';

COMMENT ON TABLE pharmacy_shortage_transfer_candidates IS
  'Patient candidate pharmacy intent after nearby stock lookup (PR2). No transfer yet.';
