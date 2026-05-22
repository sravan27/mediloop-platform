-- Migration 108: Delivery chain-of-custody foundation (UAT-critical)
--
-- Provider onboarding profile + policy acknowledgement, courier roster,
-- per-delivery courier assignment/confirmation, SLA fields, delegated recipient schema.

BEGIN;

-- ---------------------------------------------------------------------------
-- delivery_providers — profile + policy
-- ---------------------------------------------------------------------------
ALTER TABLE delivery_providers
  ADD COLUMN IF NOT EXISTS legal_name TEXT,
  ADD COLUMN IF NOT EXISTS trading_name TEXT,
  ADD COLUMN IF NOT EXISTS contact_email TEXT,
  ADD COLUMN IF NOT EXISTS contact_phone TEXT,
  ADD COLUMN IF NOT EXISTS business_registration_number TEXT,
  ADD COLUMN IF NOT EXISTS operating_countries TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS service_areas JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS onboarding_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (onboarding_status IN ('pending', 'active', 'suspended')),
  ADD COLUMN IF NOT EXISTS policy_accepted_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS policy_accepted_by_user_id UUID NULL
    REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS policy_version TEXT NULL;

UPDATE delivery_providers
   SET legal_name = COALESCE(legal_name, name),
       onboarding_status = CASE
         WHEN status = 'active' THEN 'active'
         WHEN status = 'suspended' THEN 'suspended'
         ELSE onboarding_status
       END
 WHERE legal_name IS NULL OR onboarding_status = 'pending';

-- ---------------------------------------------------------------------------
-- delivery_couriers — roster per provider
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS delivery_couriers (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_provider_id UUID NOT NULL
                       REFERENCES delivery_providers(id) ON DELETE CASCADE,
  user_id              UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  membership_id        UUID NULL REFERENCES public.user_tenants(id) ON DELETE SET NULL,
  display_name         TEXT NOT NULL,
  phone                TEXT NULL,
  status               TEXT NOT NULL DEFAULT 'active'
                       CHECK (status IN ('active', 'suspended', 'terminated')),
  handling_ack_at      TIMESTAMPTZ NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (delivery_provider_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_delivery_couriers_provider_status
  ON delivery_couriers (delivery_provider_id, status);

CREATE OR REPLACE FUNCTION trg_delivery_couriers_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_delivery_couriers_updated_at ON delivery_couriers;
CREATE TRIGGER trg_delivery_couriers_updated_at
  BEFORE UPDATE ON delivery_couriers
  FOR EACH ROW
  EXECUTE FUNCTION trg_delivery_couriers_updated_at();

-- ---------------------------------------------------------------------------
-- deliveries — courier assignment + SLA
-- ---------------------------------------------------------------------------
ALTER TABLE deliveries
  ADD COLUMN IF NOT EXISTS assigned_courier_user_id UUID NULL
    REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_by_user_id UUID NULL
    REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS assignment_confirmed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS service_level TEXT NULL
    CHECK (service_level IS NULL OR service_level IN (
      'express_4h', 'same_day', 'standard_24h', 'scheduled'
    )),
  ADD COLUMN IF NOT EXISTS promised_by TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS sla_accepted_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS sla_status TEXT NULL
    CHECK (sla_status IS NULL OR sla_status IN ('on_track', 'at_risk', 'breached'));

CREATE INDEX IF NOT EXISTS idx_deliveries_assigned_courier
  ON deliveries (assigned_courier_user_id, status)
  WHERE assigned_courier_user_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- delivery_delegated_recipients — foundation (no product UI in this PR)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS delivery_delegated_recipients (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id        UUID NOT NULL REFERENCES deliveries(id) ON DELETE CASCADE,
  patient_user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  delegate_user_id   UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status             TEXT NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'active', 'revoked')),
  token_hash         TEXT NULL,
  token_expires_at   TIMESTAMPTZ NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at         TIMESTAMPTZ NULL,
  UNIQUE (delivery_id)
);

COMMENT ON TABLE delivery_delegated_recipients IS
  'Patient-nominated Mediloop user authorized to receive a specific delivery (one-time QR).';

-- ---------------------------------------------------------------------------
-- Scan audit — courier actor when authenticated
-- ---------------------------------------------------------------------------
ALTER TABLE delivery_qr_scan_attempts
  ADD COLUMN IF NOT EXISTS courier_user_id UUID NULL
    REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS scan_actor_source TEXT NULL
    CHECK (scan_actor_source IS NULL OR scan_actor_source IN (
      'provider_api_key', 'mediloop_courier_jwt'
    ));

COMMIT;
