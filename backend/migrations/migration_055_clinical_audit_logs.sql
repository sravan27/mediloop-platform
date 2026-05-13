-- Migration 055: Clinical Audit Logs
-- Records every FHIR clinical data access for compliance and traceability

CREATE TABLE IF NOT EXISTS clinical_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NULL,
  patient_id UUID NULL,
  actor_user_id UUID NOT NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NULL,
  purpose TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'failure')),
  ip_address TEXT NULL,
  user_agent TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_clinical_audit_patient
ON clinical_audit_logs (patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_clinical_audit_actor
ON clinical_audit_logs (actor_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_clinical_audit_resource
ON clinical_audit_logs (resource_type, resource_id);
