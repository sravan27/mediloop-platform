-- ===========================================================================
-- migration_135_marketplace_customer_foundation.sql
-- PR-1 — Marketplace identity foundation (schema only; no auth routes).
--
-- Prepares:
--   public visitor → marketplace.customer_profiles (via auth.users in PR-2)
--   existing Mediloop user → linked marketplace profile (SSO in PR-3+)
--   future upgrade → patient / professional / supplier on same auth.users
--
-- See: docs/architecture/public-apps-sso-identity.md
-- ===========================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS marketplace;

COMMENT ON SCHEMA marketplace IS
  'Commercial marketplace identity, consent, and (later) carts/orders — separate from clinical public tables.';

-- ---------------------------------------------------------------------------
-- marketplace.customer_profiles — one shop buyer profile per auth.users row
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS marketplace.customer_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_origin TEXT NOT NULL DEFAULT 'unknown'
    CHECK (profile_origin IN (
      'public_signup',
      'sso_link',
      'admin_provision',
      'unknown'
    )),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'closed')),
  display_name TEXT,
  preferred_locale TEXT
    CHECK (
      preferred_locale IS NULL
      OR preferred_locale IN ('fr', 'en', 'de', 'lb')
    ),
  last_marketplace_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_marketplace_customer_profiles_status
  ON marketplace.customer_profiles (status)
  WHERE status = 'active';

COMMENT ON TABLE marketplace.customer_profiles IS
  'Shop buyer profile linked 1:1 to auth.users. Does not grant dashboard/clinical access.';
COMMENT ON COLUMN marketplace.customer_profiles.profile_origin IS
  'How the profile was created; PR-2/SSO routes set public_signup or sso_link.';
COMMENT ON COLUMN marketplace.customer_profiles.status IS
  'active = normal shop access; suspended/closed = block marketplace actions only.';

-- ---------------------------------------------------------------------------
-- marketplace.consent_preferences — explicit opt-in (defaults false)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS marketplace.consent_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  marketing_emails BOOLEAN NOT NULL DEFAULT false,
  product_recommendations BOOLEAN NOT NULL DEFAULT false,
  personalized_marketplace_content BOOLEAN NOT NULL DEFAULT false,
  supplier_promotions BOOLEAN NOT NULL DEFAULT false,
  marketing_emails_consented_at TIMESTAMPTZ,
  product_recommendations_consented_at TIMESTAMPTZ,
  personalized_marketplace_content_consented_at TIMESTAMPTZ,
  supplier_promotions_consented_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE marketplace.consent_preferences IS
  'GDPR-style marketplace consent flags; all default false until user opts in (PR-2+ APIs).';
COMMENT ON COLUMN marketplace.consent_preferences.marketing_emails IS
  'Transactional order email is separate; this is promotional email only.';

COMMIT;
