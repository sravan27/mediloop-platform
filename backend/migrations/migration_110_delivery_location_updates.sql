-- Migration 110: Live courier location updates for active deliveries.
--
-- Retention: rows are append-only operational telemetry. A scheduled cleanup job
-- (not in this migration) should purge updates older than ~30–90 days and/or
-- cascade-delete when deliveries are archived. See
-- docs/architecture/delivery-location-retention.md.

CREATE TABLE IF NOT EXISTS delivery_location_updates (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id                 UUID NOT NULL REFERENCES deliveries(id) ON DELETE CASCADE,
  delivery_provider_tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  courier_user_id             UUID NOT NULL,
  courier_membership_id       UUID NULL REFERENCES public.user_tenants(id) ON DELETE SET NULL,
  latitude                    DOUBLE PRECISION NOT NULL,
  longitude                   DOUBLE PRECISION NOT NULL,
  accuracy_meters             DOUBLE PRECISION NULL,
  heading                     DOUBLE PRECISION NULL,
  speed_mps                   DOUBLE PRECISION NULL,
  recorded_at                 TIMESTAMPTZ NOT NULL,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT delivery_location_updates_lat_range
    CHECK (latitude >= -90 AND latitude <= 90),
  CONSTRAINT delivery_location_updates_lng_range
    CHECK (longitude >= -180 AND longitude <= 180)
);

CREATE INDEX IF NOT EXISTS idx_delivery_location_updates_delivery_recorded
  ON delivery_location_updates (delivery_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_delivery_location_updates_tenant_recorded
  ON delivery_location_updates (delivery_provider_tenant_id, recorded_at DESC);

COMMENT ON TABLE delivery_location_updates IS
  'Append-only courier GPS samples during active assigned deliveries. No clinical data.';
