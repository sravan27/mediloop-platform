-- Migration 071: Clinical Audit Logs — back-fill workflow FKs
--
-- Now that prescriptions / pharmacy_orders / deliveries all exist, we can
-- promote the loose UUID columns added in migration_056 to real foreign keys.
--
-- ON DELETE SET NULL preserves the audit row even if the underlying aggregate
-- is deleted (regulatory retention). NOT VALID is intentional: we don't
-- back-validate historical rows, which keeps the migration fast on existing
-- data and the constraint is only enforced on new INSERTs/UPDATEs.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'clinical_audit_logs_prescription_fk'
  ) THEN
    ALTER TABLE clinical_audit_logs
      ADD CONSTRAINT clinical_audit_logs_prescription_fk
      FOREIGN KEY (prescription_id) REFERENCES prescriptions(id) ON DELETE SET NULL
      NOT VALID;
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'clinical_audit_logs_order_fk'
  ) THEN
    ALTER TABLE clinical_audit_logs
      ADD CONSTRAINT clinical_audit_logs_order_fk
      FOREIGN KEY (order_id) REFERENCES pharmacy_orders(id) ON DELETE SET NULL
      NOT VALID;
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'clinical_audit_logs_delivery_fk'
  ) THEN
    ALTER TABLE clinical_audit_logs
      ADD CONSTRAINT clinical_audit_logs_delivery_fk
      FOREIGN KEY (delivery_id) REFERENCES deliveries(id) ON DELETE SET NULL
      NOT VALID;
  END IF;
END$$;
