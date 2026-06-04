-- ===========================================================================
-- migration_137_oauth_authorization_codes.sql
-- PR-3 — Authorization-code SSO (PKCE, hashed codes, single-use).
-- ===========================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS auth.oauth_authorization_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_hash TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  code_challenge_method TEXT NOT NULL
    CHECK (code_challenge_method IN ('S256')),
  state TEXT NULL,
  return_to TEXT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_oauth_auth_codes_code_hash
  ON auth.oauth_authorization_codes (code_hash);

CREATE INDEX IF NOT EXISTS idx_oauth_auth_codes_user_id
  ON auth.oauth_authorization_codes (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_oauth_auth_codes_client_id
  ON auth.oauth_authorization_codes (client_id, expires_at DESC);

CREATE INDEX IF NOT EXISTS idx_oauth_auth_codes_expires_unconsumed
  ON auth.oauth_authorization_codes (expires_at)
  WHERE consumed_at IS NULL;

COMMENT ON TABLE auth.oauth_authorization_codes IS
  'PR-3 — one-time OAuth authorization codes for public app SSO (PKCE S256; store hash only).';

COMMIT;
