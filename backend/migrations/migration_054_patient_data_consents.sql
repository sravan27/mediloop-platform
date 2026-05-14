-- Migration 054: Patient Data Consents
-- Stores patient consent records for FHIR clinical data access

CREATE TABLE IF NOT EXISTS patient_data_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL,
  actor_user_id UUID NULL,
  tenant_id UUID NULL,
  purpose TEXT NOT NULL,
  scope TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'revoked', 'expired')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_patient_data_consents_patient
ON patient_data_consents (patient_id, status);

CREATE INDEX IF NOT EXISTS idx_patient_data_consents_actor
ON patient_data_consents (actor_user_id, status);
