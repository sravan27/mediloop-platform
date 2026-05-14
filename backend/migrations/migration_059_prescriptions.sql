-- Migration 059: Prescriptions
--
-- Core medical/legal object. See spec 01_domain_model_and_statuses and
-- 02_database_schema. A prescription is owned by a prescriber acting inside
-- a tenant context and is bound to either a human patient or, for vet use,
-- an animal owned by a human patient.
--
-- The status / secure_control_status / official_system_status columns are
-- intentionally TEXT + CHECK rather than enum types so future status strings
-- can be added without ALTER TYPE round-trips. Keep CHECK lists synced with
-- backend/modules/prescriptions/types/statuses.ts.
--
-- `animal_id` is nullable from day 1 — the data model is vet-ready even
-- though no vet UI ships in Phase 1.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Legacy table eviction
-- ---------------------------------------------------------------------------
-- A minimal `public.prescriptions` stub was created back in migration_018
-- (columns: doctor_id, patient_id, medication_name, dosage, frequency,
-- duration, notes, status, ...). It was used by the demo `/api/prescriptions`
-- routes in clinical.ts but is functionally inert (no FK references, no rows
-- in any production environment).
--
-- We rename it out of the way so the prescription-workflow can take the
-- canonical name. The legacy stub stays available as `legacy_prescriptions_v1`
-- and the (few) consumers in clinical.ts / clinicalDirectMessages.ts /
-- legacyClinicalReview.ts / seed_clinical_platform_demo.sql are updated in
-- the same PR to point at it. Phase 2 will delete the stub once those routes
-- are re-implemented on the new schema.
--
-- The DO block is idempotent: it only renames if the table currently has the
-- legacy column shape AND does NOT yet have a workflow-shape column.
--
-- Sentinel column: `prescriber_user_id`. We use it (rather than the tenant
-- column) because the canonical tenant column on the new schema is
-- `professional_tenant_id`, which also exists on the legacy table (added by
-- migration_020). `prescriber_user_id` is unique to the workflow schema.
DO $$
BEGIN
  IF EXISTS (
        SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'prescriptions'
           AND column_name = 'medication_name'
      )
     AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'prescriptions'
           AND column_name = 'prescriber_user_id'
      )
     AND NOT EXISTS (
        SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = 'legacy_prescriptions_v1'
      )
  THEN
    ALTER TABLE public.prescriptions RENAME TO legacy_prescriptions_v1;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS prescriptions (
  id                                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code                          TEXT NOT NULL CHECK (country_code IN ('FR', 'LU')),

  -- Subject (one of patient_id or [patient_id + animal_id] for vet use).
  patient_id                            UUID NOT NULL,
  animal_id                             UUID NULL,

  -- Prescriber & tenant context.
  --
  -- Option C attribution (docs/architecture-option-c-decisions.md §5):
  --   * professional_tenant_id — tenant under which the prescriber acted.
  --   * created_by_membership_id — acting membership (nullable so legacy /
  --     system-issued rows can be inserted without one, populated by routes
  --     in Phase 2 from the resolved active membership).
  prescriber_user_id                    UUID NOT NULL,
  professional_tenant_id                UUID NOT NULL,
  created_by_membership_id              UUID NULL,
  prescriber_type                       TEXT NOT NULL
                                          CHECK (prescriber_type IN
                                            ('doctor', 'veterinarian', 'dentist', 'midwife', 'other')),

  -- Classification.
  prescription_type                     TEXT NOT NULL
                                          CHECK (prescription_type IN ('normal', 'secure')),
  recurrence_type                       TEXT NOT NULL
                                          CHECK (recurrence_type IN ('one_off', 'recurring')),

  -- Lifecycle.
  status                                TEXT NOT NULL DEFAULT 'draft'
                                          CHECK (status IN (
                                            'draft',
                                            'clinically_validated',
                                            'signed',
                                            'official_submission_pending',
                                            'officially_submitted',
                                            'official_submission_failed',
                                            'sent_to_patient',
                                            'sent_to_pharmacy',
                                            'partially_fulfilled',
                                            'fulfilled',
                                            'cancelled',
                                            'expired'
                                          )),
  secure_control_status                 TEXT NOT NULL DEFAULT 'not_secure'
                                          CHECK (secure_control_status IN (
                                            'not_secure',
                                            'requires_strong_auth',
                                            'requires_official_submission',
                                            'requires_manual_review',
                                            'approved_for_signing',
                                            'blocked'
                                          )),
  official_system_status                TEXT NOT NULL DEFAULT 'not_submitted'
                                          CHECK (official_system_status IN (
                                            'not_submitted',
                                            'submission_pending',
                                            'submitted',
                                            'submission_failed',
                                            'cancelled_officially'
                                          )),

  -- Clinical context (free text).
  clinical_context                      TEXT NULL,

  -- Official integration references (encrypted refs only; never raw payload).
  official_prescription_id              TEXT NULL,
  official_prescription_qr_payload_ref  TEXT NULL,

  -- Storage references.
  signed_document_file_id               UUID NULL,

  -- Validity & timeline.
  expires_at                            TIMESTAMPTZ NULL,
  signed_at                             TIMESTAMPTZ NULL,
  cancelled_at                          TIMESTAMPTZ NULL,
  cancellation_reason                   TEXT NULL,

  created_at                            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                            TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Idempotent post-CREATE adjustments (for DBs that already applied an earlier
-- revision of this migration with the old column name `prescriber_tenant_id`
-- and without `created_by_membership_id`).
-- ---------------------------------------------------------------------------

-- Rename prescriber_tenant_id → professional_tenant_id if needed.
DO $$
BEGIN
  IF EXISTS (
        SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'prescriptions'
           AND column_name = 'prescriber_tenant_id'
      )
     AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'prescriptions'
           AND column_name = 'professional_tenant_id'
      )
  THEN
    ALTER TABLE public.prescriptions
      RENAME COLUMN prescriber_tenant_id TO professional_tenant_id;
  END IF;
END $$;

-- Add created_by_membership_id if missing.
ALTER TABLE public.prescriptions
  ADD COLUMN IF NOT EXISTS created_by_membership_id UUID NULL;

-- Step 1: Move any legacy-table indexes that would collide with the canonical
-- names out of the way. `legacy_prescriptions_v1` may carry:
--   * `idx_prescriptions_patient`               (from migration_059 on legacy)
--   * `idx_prescriptions_professional_tenant`   (from migration_020)
-- Both index names are reserved for the new workflow schema, so we prefix
-- the legacy copies with `legacy_` to free the namespace.
DO $$
BEGIN
  IF EXISTS (
        SELECT 1 FROM pg_indexes
         WHERE schemaname = 'public'
           AND tablename  = 'legacy_prescriptions_v1'
           AND indexname  = 'idx_prescriptions_professional_tenant'
      )
  THEN
    ALTER INDEX public.idx_prescriptions_professional_tenant
      RENAME TO legacy_idx_prescriptions_professional_tenant;
  END IF;

  IF EXISTS (
        SELECT 1 FROM pg_indexes
         WHERE schemaname = 'public'
           AND tablename  = 'legacy_prescriptions_v1'
           AND indexname  = 'idx_prescriptions_patient'
      )
  THEN
    ALTER INDEX public.idx_prescriptions_patient
      RENAME TO legacy_idx_prescriptions_patient;
  END IF;
END $$;

-- Step 2: Rename the new table's tenant index to the canonical name (only
-- meaningful on DBs that applied an earlier revision of this migration with
-- the old `prescriber_tenant_id` column).
DO $$
BEGIN
  IF EXISTS (
        SELECT 1 FROM pg_indexes
         WHERE schemaname = 'public'
           AND tablename  = 'prescriptions'
           AND indexname  = 'idx_prescriptions_prescriber_tenant'
      )
     AND NOT EXISTS (
        SELECT 1 FROM pg_indexes
         WHERE schemaname = 'public'
           AND tablename  = 'prescriptions'
           AND indexname  = 'idx_prescriptions_professional_tenant'
      )
  THEN
    ALTER INDEX public.idx_prescriptions_prescriber_tenant
      RENAME TO idx_prescriptions_professional_tenant;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_prescriptions_patient
  ON prescriptions (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_prescriptions_professional_tenant
  ON prescriptions (professional_tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_prescriptions_prescriber_user
  ON prescriptions (prescriber_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_prescriptions_created_by_membership
  ON prescriptions (created_by_membership_id)
  WHERE created_by_membership_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_prescriptions_status
  ON prescriptions (status);
CREATE INDEX IF NOT EXISTS idx_prescriptions_country
  ON prescriptions (country_code);
CREATE INDEX IF NOT EXISTS idx_prescriptions_animal
  ON prescriptions (animal_id)
  WHERE animal_id IS NOT NULL;

-- Auto-bump updated_at on UPDATE.
CREATE OR REPLACE FUNCTION trg_prescriptions_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prescriptions_set_updated_at ON prescriptions;
CREATE TRIGGER trg_prescriptions_set_updated_at
  BEFORE UPDATE ON prescriptions
  FOR EACH ROW
  EXECUTE FUNCTION trg_prescriptions_set_updated_at();
