-- Migration 053: FHIR Resource Links
-- Maps Mediloop internal UUIDs to HAPI FHIR resource IDs

CREATE TABLE IF NOT EXISTS fhir_resource_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NULL,
  mediloop_resource_type TEXT NOT NULL,
  mediloop_resource_id UUID NOT NULL,
  fhir_resource_type TEXT NOT NULL,
  fhir_resource_id TEXT NOT NULL,
  fhir_version TEXT NOT NULL DEFAULT 'R4',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (mediloop_resource_type, mediloop_resource_id, fhir_resource_type)
);

CREATE INDEX IF NOT EXISTS idx_fhir_resource_links_tenant
ON fhir_resource_links (tenant_id);

CREATE INDEX IF NOT EXISTS idx_fhir_resource_links_fhir
ON fhir_resource_links (fhir_resource_type, fhir_resource_id);

CREATE INDEX IF NOT EXISTS idx_fhir_resource_links_mediloop
ON fhir_resource_links (mediloop_resource_type, mediloop_resource_id);
