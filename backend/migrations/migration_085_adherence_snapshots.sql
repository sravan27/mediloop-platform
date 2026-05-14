-- Migration 085: Adherence Snapshots
--
-- Phase B (adherence engine).
--
-- An immutable, point-in-time record of how a recurring_prescription_plan
-- is doing on adherence, computed from the factors the spec calls out:
--
--   adherence_score = weighted blend of present components, where each
--   component is in the [0, 100] range AFTER renormalisation
--   (Phase B Choice 1.A — "renormalise present components"):
--
--   * refill_timing_score     — expected_days_supply / actual_days_between_refills
--   * refill_completion_score — completed_refills / expected_refills
--   * dose_confirmation_score — (Phase C scaffold — always NULL for Phase B)
--   * clinical_signal_score   — (Phase D — always NULL for Phase B)
--
-- Why a snapshot table, not a derived view
-- ----------------------------------------
-- The spec requires explainability ("why was this score generated?")
-- and a stable timeline. A view recomputed on read would silently
-- shift its answers as the underlying refill rows mutate, which is
-- exactly what we DON'T want for a clinical-assistance signal. Each
-- snapshot is therefore IMMUTABLE — no UPDATE column on the table.
--
-- Triggers (resolver-side)
-- ------------------------
-- 1. The `delivery.completed` outbox handler builds one snapshot per
--    plan affected.
-- 2. A periodic adherence sweep emits `adherence.cycle_late` and
--    builds one snapshot when a plan is more than the configured
--    grace period past its expected refill date (Phase B Choice 2.A).
--
-- Severe-risk audit (Phase B Choice 3.A)
-- --------------------------------------
-- When the spec's severe-risk criteria fire (§11.2 — adherence_score
-- < 60 for 2 consecutive cycles, or refill delayed > 14 days), the
-- engine flips `severe_risk_triggered = TRUE` and emits
-- `adherence.severe_risk_detected` to the outbox. No notification
-- handler subscribes to it yet — the audit trail is the entire Phase
-- B deliverable until we tune false positives.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS adherence_snapshots (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Subject identification.
  recurring_plan_id           UUID NOT NULL
                                REFERENCES recurring_prescription_plans(id) ON DELETE CASCADE,
  prescription_id             UUID NOT NULL
                                REFERENCES prescriptions(id) ON DELETE CASCADE,
  prescription_item_id        UUID NOT NULL
                                REFERENCES prescription_items(id) ON DELETE CASCADE,
  patient_id                  UUID NOT NULL,
  animal_id                   UUID NULL,

  -- Provenance.
  triggered_by_event          TEXT NOT NULL
                                CHECK (triggered_by_event IN (
                                  'delivery.completed',
                                  'refill.fulfilled',
                                  'sweep',
                                  'manual'
                                )),
  --  The outbox row id (when event-driven) or NULL for sweep/manual.
  triggered_by_outbox_id      UUID NULL,
  --  Number of consecutive cycles with adherence_score < 60 leading
  --  up to (and including) this snapshot. Used by the severe-risk
  --  rule from §11.2 and explainable from the row alone.
  consecutive_low_cycles      INTEGER NOT NULL DEFAULT 0
                                CHECK (consecutive_low_cycles >= 0),

  -- Component scores. Each is in [0, 200] to leave headroom for the
  -- spec's "121-140% — possible early overuse" and ">140% — significant
  -- anomaly" classes BEFORE we clamp to the [0,100] band used for the
  -- weighted score.
  refill_timing_score         NUMERIC(6, 2) NULL,
  refill_completion_score     NUMERIC(6, 2) NULL,
  dose_confirmation_score     NUMERIC(6, 2) NULL,   -- Phase C — always NULL in Phase B.
  clinical_signal_score       NUMERIC(6, 2) NULL,   -- Phase D — always NULL in Phase B.

  -- Aggregate (renormalised over the components that were present).
  --   "unscored" reflects PRN, brand-new plan with no cycle yet, or
  --   plans where required consumption inputs are missing.
  adherence_score             NUMERIC(6, 2) NULL,
  adherence_risk_level        TEXT NOT NULL
                                CHECK (adherence_risk_level IN (
                                  'green',
                                  'orange',
                                  'red',
                                  'unscored'
                                )),

  -- Explainability bag — the resolver dumps the inputs + which
  -- components contributed and at what (renormalised) weight, so the
  -- doctor UI can render a faithful "why this score?" view without
  -- re-running any math.
  components_json             JSONB NOT NULL DEFAULT '{}'::jsonb,

  -- Flags.
  is_prn                      BOOLEAN NOT NULL DEFAULT FALSE,
  severe_risk_triggered       BOOLEAN NOT NULL DEFAULT FALSE,

  -- Reference window the snapshot covers (helps the UI plot timelines
  -- and lets the resolver de-duplicate sweeps).
  window_start_date           DATE NULL,
  window_end_date             DATE NULL,

  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One snapshot per (plan, outbox-event) so retries of the same event
-- don't double-record. The partial uniqueness lets sweep/manual rows
-- co-exist for the same plan without colliding.
CREATE UNIQUE INDEX IF NOT EXISTS uq_adherence_snapshot_event
  ON adherence_snapshots (recurring_plan_id, triggered_by_outbox_id)
  WHERE triggered_by_outbox_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_adherence_snapshots_plan_created
  ON adherence_snapshots (recurring_plan_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_adherence_snapshots_patient
  ON adherence_snapshots (patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_adherence_snapshots_severe
  ON adherence_snapshots (severe_risk_triggered, created_at DESC)
  WHERE severe_risk_triggered = TRUE;

COMMENT ON TABLE adherence_snapshots IS
  'Immutable per-cycle adherence scores for recurring_prescription_plans (Phase B).';
