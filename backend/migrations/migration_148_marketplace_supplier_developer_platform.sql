-- migration_148_marketplace_supplier_developer_platform.sql
-- PR-18 — Supplier API keys, webhook endpoints, and delivery log.

BEGIN;

CREATE TABLE IF NOT EXISTS marketplace.supplier_api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  scopes TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active',
  last_used_at TIMESTAMPTZ NULL,
  expires_at TIMESTAMPTZ NULL,
  created_by_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ NULL,
  CONSTRAINT supplier_api_keys_status_check CHECK (
    status IN ('active', 'revoked', 'expired')
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_marketplace_supplier_api_keys_hash
  ON marketplace.supplier_api_keys (key_hash);

CREATE INDEX IF NOT EXISTS idx_marketplace_supplier_api_keys_tenant_status
  ON marketplace.supplier_api_keys (seller_tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS marketplace.supplier_webhook_endpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  description TEXT NULL,
  event_types TEXT[] NOT NULL DEFAULT '{}',
  secret_hash TEXT NOT NULL,
  secret_ciphertext TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  disabled_at TIMESTAMPTZ NULL,
  CONSTRAINT supplier_webhook_endpoints_status_check CHECK (
    status IN ('active', 'disabled', 'failed')
  )
);

CREATE INDEX IF NOT EXISTS idx_marketplace_supplier_webhook_endpoints_tenant
  ON marketplace.supplier_webhook_endpoints (seller_tenant_id, status);

CREATE TABLE IF NOT EXISTS marketplace.supplier_webhook_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint_id UUID NOT NULL REFERENCES marketplace.supplier_webhook_endpoints(id) ON DELETE CASCADE,
  seller_tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  response_status INTEGER NULL,
  response_body_preview TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  delivered_at TIMESTAMPTZ NULL,
  failed_at TIMESTAMPTZ NULL,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT supplier_webhook_deliveries_status_check CHECK (
    status IN ('pending', 'delivered', 'failed')
  )
);

CREATE INDEX IF NOT EXISTS idx_marketplace_supplier_webhook_deliveries_pending
  ON marketplace.supplier_webhook_deliveries (status, next_attempt_at)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_marketplace_supplier_webhook_deliveries_endpoint
  ON marketplace.supplier_webhook_deliveries (endpoint_id, created_at DESC);

COMMENT ON TABLE marketplace.supplier_api_keys IS
  'PR-18 — Machine API keys for supplier marketplace integrations (hash only).';
COMMENT ON TABLE marketplace.supplier_webhook_endpoints IS
  'PR-18 — Supplier webhook subscription endpoints.';
COMMENT ON TABLE marketplace.supplier_webhook_deliveries IS
  'PR-18 — Outbound webhook delivery attempts and history.';

COMMIT;
