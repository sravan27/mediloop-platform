-- Migration 056: Extend clinical_audit_logs with prescription/order/delivery context
--
-- Adds dedicated foreign-key-style columns so prescription/order/delivery audit
-- queries don't have to round-trip through the `metadata` jsonb. Per spec
-- 02_database_schema and 10_security_compliance, prescription audit events
-- must be queryable directly by prescription_id, order_id, and delivery_id.
--
-- All new columns are nullable so existing FHIR audit rows (and any future
-- non-prescription clinical audit rows) continue to work unchanged.

ALTER TABLE clinical_audit_logs
  ADD COLUMN IF NOT EXISTS prescription_id UUID NULL,
  ADD COLUMN IF NOT EXISTS order_id        UUID NULL,
  ADD COLUMN IF NOT EXISTS delivery_id     UUID NULL,
  ADD COLUMN IF NOT EXISTS actor_tenant_id UUID NULL,
  ADD COLUMN IF NOT EXISTS actor_role      TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_clinical_audit_prescription
  ON clinical_audit_logs (prescription_id, created_at DESC)
  WHERE prescription_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_clinical_audit_order
  ON clinical_audit_logs (order_id, created_at DESC)
  WHERE order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_clinical_audit_delivery
  ON clinical_audit_logs (delivery_id, created_at DESC)
  WHERE delivery_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_clinical_audit_actor_tenant
  ON clinical_audit_logs (actor_tenant_id, created_at DESC)
  WHERE actor_tenant_id IS NOT NULL;
