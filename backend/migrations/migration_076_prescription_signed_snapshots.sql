-- ===========================================================================
-- migration_076_prescription_signed_snapshots.sql
--
-- Phase 2 PR 2 — clinical validation + signing.
--
-- When a prescription is signed (clinically_validated -> signed), we
-- freeze a complete copy of the prescription + items + actor identity
-- into this table. The snapshot is the legally-binding record: even if
-- the underlying prescription / items rows are later edited, redacted,
-- or cancelled, the signed snapshot stays exactly as the prescriber
-- saw it at signing time.
--
-- Design notes
--
-- * One signature per prescription (UNIQUE on prescription_id). A
--   re-sign would replace the original — but the service refuses to
--   re-sign a row that's already past `signed`, so this is mostly a
--   defence-in-depth invariant.
--
-- * `snapshot_jsonb` is the full payload. It is *deliberately*
--   denormalised: we copy the prescription columns + the items array +
--   actor/membership metadata so the row is self-contained. No JOINs
--   are needed to read it back.
--
-- * `snapshot_hash` is the SHA-256 of a canonical JSON encoding of
--   `snapshot_jsonb`. It is computed by the service (not by a Postgres
--   trigger) so the hashing algorithm + canonicalisation rule can
--   evolve without a migration. The column is `CHECK char_length=64` so
--   accidental writes of un-hashed strings fail loudly.
--
-- * Later PRs can add `signature_algorithm`, `signature_data`, and a
--   `provider_certificate_id` column for real digital signatures
--   (LuxTrust / eIDAS / French CPS). The current scheme is a
--   "system-attested" signature: the prescriber's authenticated session
--   + their membership in the professional tenant is the attestation.
--
-- Idempotency
--   `CREATE TABLE IF NOT EXISTS` + every constraint name explicit so
--   re-running on a partially-migrated DB is a no-op. Indexes use the
--   `IF NOT EXISTS` clause.
-- ===========================================================================

CREATE TABLE IF NOT EXISTS prescription_signed_snapshots (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- One-to-one with prescriptions. The UNIQUE constraint also serves as
  -- our "you cannot sign the same prescription twice" guard at the DB
  -- level, in addition to the service-layer status-transition check.
  prescription_id             UUID NOT NULL
                                 REFERENCES prescriptions(id)
                                 ON DELETE RESTRICT,

  -- When the signature was captured. Mirrors prescriptions.signed_at
  -- (which the service flips at the same moment in the same tx). Stored
  -- redundantly so a join is never needed to filter "signatures after X".
  signed_at                   TIMESTAMPTZ NOT NULL,

  -- Acting prescriber identity (Option C attribution).
  signed_by_user_id           UUID NOT NULL,
  signed_by_tenant_id         UUID NOT NULL,
  signed_by_membership_id     UUID NULL,

  -- The frozen payload. Shape is documented in PrescriptionSignedSnapshot
  -- (backend/modules/prescriptions/types/signedSnapshot.ts). Validating
  -- the JSON shape is intentionally left to the application layer — the
  -- column type is `JSONB NOT NULL` so writes are still type-safe but
  -- schema evolution doesn't require a Postgres trigger rewrite.
  snapshot_jsonb              JSONB NOT NULL,

  -- SHA-256 of the canonicalised snapshot. 64-char lowercase hex.
  snapshot_hash               TEXT NOT NULL
                                 CHECK (char_length(snapshot_hash) = 64),

  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT uq_prescription_signed_snapshots_prescription
    UNIQUE (prescription_id)
);

-- Lookup by prescriber: "show me everything Dr X has signed lately".
CREATE INDEX IF NOT EXISTS idx_prescription_signed_snapshots_user
  ON prescription_signed_snapshots (signed_by_user_id, signed_at DESC);

-- Lookup by tenant: "show me everything Clinic A signed lately".
CREATE INDEX IF NOT EXISTS idx_prescription_signed_snapshots_tenant
  ON prescription_signed_snapshots (signed_by_tenant_id, signed_at DESC);

-- Lookup by membership for multi-workplace audit (Option C).
CREATE INDEX IF NOT EXISTS idx_prescription_signed_snapshots_membership
  ON prescription_signed_snapshots (signed_by_membership_id)
  WHERE signed_by_membership_id IS NOT NULL;
