-- Migration 082: Delivery providers + API keys (Phase 2 PR 8).
--
-- Adds the auth backing table for the public delivery-scan endpoint.
--
-- Design
-- ------
-- A delivery provider (e.g. "Chronopost", "DPD France", "Mediloop
-- Direct Couriers") onboards once; we mint one or more API keys
-- per provider. Drivers / scan apps present a key via the
-- `x-delivery-provider-key` HTTP header on POST /api/delivery/scan.
--
-- Why two tables instead of one
-- -----------------------------
-- A single "delivery_providers.api_key_hash" column would force a
-- full provider re-onboarding to rotate a key. Splitting into
-- (delivery_providers) and (delivery_provider_api_keys) lets us:
--
--   - issue multiple keys per provider (per environment, per
--     scanner app, per individual driver) without touching the
--     provider row;
--   - rotate or revoke a key instantly (`revoked_at`);
--   - audit "last used" per key independently of the provider.
--
-- Security
-- --------
-- Only the SHA-256 hash of each key is stored. Raw keys are
-- returned ONCE by the (future) admin "mint key" endpoint and
-- never persisted server-side. The schema therefore looks just
-- like the delivery-token model used in migration_070_deliveries,
-- on purpose: anyone with DB read access cannot replay scans.
--
-- The `name` columns are descriptive only; key matching always
-- goes through the hash.
--
-- Forward compatibility
-- ---------------------
-- The provider's `metadata` JSONB is intentionally free-form for
-- now. Future PRs (driver-level identity, geo restrictions,
-- per-region key scoping) can land as new top-level columns or
-- as metadata keys without a migration storm.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- delivery_providers
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS delivery_providers (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name         TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active', 'suspended', 'archived')),
  metadata     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_delivery_providers_status
  ON delivery_providers (status, created_at DESC);

CREATE OR REPLACE FUNCTION trg_delivery_providers_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_delivery_providers_updated_at ON delivery_providers;
CREATE TRIGGER trg_delivery_providers_updated_at
  BEFORE UPDATE ON delivery_providers
  FOR EACH ROW
  EXECUTE FUNCTION trg_delivery_providers_updated_at();

-- ---------------------------------------------------------------------------
-- delivery_provider_api_keys
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS delivery_provider_api_keys (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_provider_id UUID NOT NULL REFERENCES delivery_providers(id) ON DELETE CASCADE,

  -- Human-readable label ("prod-scanner-app", "staging", "driver-jdoe").
  -- Helps ops identify which key fired when reviewing scan audit logs.
  name                 TEXT NOT NULL,

  -- SHA-256 hex of the raw key. Hex (not base64) for consistency
  -- with delivery_verification_token_hash in migration_070.
  api_key_hash         TEXT NOT NULL,

  status               TEXT NOT NULL DEFAULT 'active'
                         CHECK (status IN ('active', 'revoked')),
  revoked_at           TIMESTAMPTZ NULL,
  last_used_at         TIMESTAMPTZ NULL,

  -- Optional self-expiry so on-call can mint short-lived keys
  -- without a manual revocation step.
  expires_at           TIMESTAMPTZ NULL,

  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- The hot path (scan endpoint) looks up a single key by hash. The
-- index covers both validity filters: status AND (expires_at NULL
-- OR > now()) at the application level.
CREATE UNIQUE INDEX IF NOT EXISTS idx_delivery_provider_api_keys_hash_unique
  ON delivery_provider_api_keys (api_key_hash);

CREATE INDEX IF NOT EXISTS idx_delivery_provider_api_keys_provider
  ON delivery_provider_api_keys (delivery_provider_id, status, created_at DESC);

CREATE OR REPLACE FUNCTION trg_delivery_provider_api_keys_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_delivery_provider_api_keys_updated_at
  ON delivery_provider_api_keys;
CREATE TRIGGER trg_delivery_provider_api_keys_updated_at
  BEFORE UPDATE ON delivery_provider_api_keys
  FOR EACH ROW
  EXECUTE FUNCTION trg_delivery_provider_api_keys_updated_at();
