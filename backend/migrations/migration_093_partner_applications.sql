-- Migration 093: Partnership / provider application intake (lead workflow only).
-- Does NOT create users, supplier tenants, or auth accounts.

BEGIN;

CREATE TABLE IF NOT EXISTS partner_applications (
  id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name                    TEXT NOT NULL,
  business_type                   TEXT NOT NULL,
  country                         TEXT NOT NULL,
  website                         TEXT NULL,
  company_size                    TEXT NULL,
  first_name                      TEXT NOT NULL,
  last_name                       TEXT NOT NULL,
  business_email                  TEXT NOT NULL,
  phone_number                    TEXT NULL,
  job_title                       TEXT NULL,
  partnership_interests           TEXT[] NOT NULL DEFAULT '{}',
  products_services_description   TEXT NOT NULL,
  supplies_pharmacies             BOOLEAN NULL,
  countries_served                TEXT NULL,
  expected_monthly_order_volume   TEXT NULL,
  api_access_required             BOOLEAN NULL,
  compliance_accuracy_confirmed   BOOLEAN NOT NULL DEFAULT FALSE,
  contact_consent_confirmed       BOOLEAN NOT NULL DEFAULT FALSE,
  status                          TEXT NOT NULL DEFAULT 'pending'
                                  CHECK (status IN (
                                    'pending',
                                    'reviewing',
                                    'approved',
                                    'rejected'
                                  )),
  created_at                      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_partner_applications_status_created
  ON partner_applications (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_partner_applications_business_email
  ON partner_applications (lower(business_email));

COMMIT;
