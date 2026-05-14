-- Migration 086: Dose Confirmations (Phase C scaffold)
--
-- Phase B Choice 4.A — scaffold-only.
--
-- This table is created NOW so Phase C (patient app dose-confirmation
-- prompts + reminder cron) can land without an additional schema migration
-- and so the adherence engine can already wire dose_confirmation_score
-- into the renormalised formula when Phase C activates.
--
-- IMPORTANT: no API route, no notification worker, and no contribution
-- to `adherence_score` reads this table in Phase B. The repository
-- exists to make Phase C a code-only change.
--
-- Patient privacy
-- ---------------
-- The optional `note` column stores free-text patient feedback (e.g.
-- "felt nauseous, took half") and is therefore GDPR-sensitive. Phase
-- B does NOT serve this column to any handler/notification. Phase C
-- must surface it ONLY through patient-self and prescriber-of-record
-- endpoints.
--
-- `scheduled_at` is the time the patient was prompted to confirm a
-- dose (or `NULL` for unscheduled, free-form entries — supported for
-- caregiver mode in Phase C).
--
-- `confirmed_at` is the time the patient (or device) responded. NULL
-- when the action is `no_response` and the prompt expired.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS dose_confirmations (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  recurring_plan_id       UUID NOT NULL
                            REFERENCES recurring_prescription_plans(id) ON DELETE CASCADE,
  prescription_item_id    UUID NOT NULL
                            REFERENCES prescription_items(id) ON DELETE CASCADE,
  patient_id              UUID NOT NULL,
  animal_id               UUID NULL,

  scheduled_at            TIMESTAMPTZ NULL,
  confirmed_at            TIMESTAMPTZ NULL,

  -- §7.1 of the spec: "Did you take your medication?" → Taken / Skip /
  -- Snooze / Side effect / Doctor paused treatment / I ran out / Other.
  -- `no_response` is added so a Phase-C cron can age out unanswered
  -- prompts without losing them.
  action                  TEXT NOT NULL
                            CHECK (action IN (
                              'taken',
                              'skipped',
                              'snoozed',
                              'side_effect',
                              'paused_by_doctor',
                              'ran_out',
                              'other',
                              'no_response'
                            )),

  -- Optional patient note. Truncated by the writer at 280 chars
  -- (Phase C); the DB still allows TEXT to leave room for caregiver-mode
  -- extension later.
  note                    TEXT NULL,

  -- §8.2 — smart packaging roadmap. Phase B records 'patient_app'
  -- exclusively; Phase C+D activates the other sources.
  source                  TEXT NOT NULL DEFAULT 'patient_app'
                            CHECK (source IN (
                              'patient_app',
                              'smart_pillbox_ble',
                              'smart_pillbox_nfc',
                              'caregiver',
                              'dispensing_robot'
                            )),

  created_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dose_confirmations_plan_scheduled
  ON dose_confirmations (recurring_plan_id, scheduled_at DESC);

CREATE INDEX IF NOT EXISTS idx_dose_confirmations_patient_action
  ON dose_confirmations (patient_id, action);

COMMENT ON TABLE dose_confirmations IS
  'Patient/device dose-confirmation events. Phase B = scaffold only; activated by Phase C.';
