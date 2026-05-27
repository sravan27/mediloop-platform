-- Migration 112: Supplier application approval workflow foundation.
-- Public intake only creates supplier application rows.
-- Supplier tenant provisioning is superadmin-controlled and explicit.

BEGIN;

CREATE TABLE IF NOT EXISTS supplier_applications (
  id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name                    TEXT NOT NULL,
  legal_name                      TEXT NOT NULL,
  contact_name                    TEXT NOT NULL,
  contact_email                   TEXT NOT NULL,
  contact_phone                   TEXT NOT NULL,
  business_registration_number    TEXT NULL,
  vat_number                      TEXT NULL,
  country                         TEXT NOT NULL,
  address_json                    JSONB NULL,
  product_categories              TEXT[] NULL,
  message                         TEXT NULL,
  status                          TEXT NOT NULL DEFAULT 'submitted'
                                  CHECK (status IN (
                                    'submitted',
                                    'under_review',
                                    'needs_more_info',
                                    'approved',
                                    'rejected',
                                    'tenant_created',
                                    'onboarded',
                                    'suspended'
                                  )),
  reviewed_by_user_id             UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at                     TIMESTAMPTZ NULL,
  review_note                     TEXT NULL,
  created_supplier_tenant_id      UUID NULL REFERENCES public.tenants(id) ON DELETE SET NULL,
  pending_admin_invite_email      TEXT NULL,
  created_at                      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_supplier_applications_status_created_at
  ON supplier_applications (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_supplier_applications_contact_email
  ON supplier_applications (lower(contact_email));

-- Prevent multiple open applications for same company+contact pair.
CREATE UNIQUE INDEX IF NOT EXISTS uq_supplier_applications_company_email_open
  ON supplier_applications (lower(company_name), lower(contact_email))
  WHERE status IN ('submitted', 'under_review', 'needs_more_info', 'approved');

COMMIT;
