-- Migration 111: Cached route / ETA estimates per delivery (logistics only).

CREATE TABLE IF NOT EXISTS delivery_route_estimates (
  delivery_id                   UUID PRIMARY KEY REFERENCES deliveries(id) ON DELETE CASCADE,
  origin_latitude               DOUBLE PRECISION NOT NULL,
  origin_longitude              DOUBLE PRECISION NOT NULL,
  destination_latitude          DOUBLE PRECISION NOT NULL,
  destination_longitude         DOUBLE PRECISION NOT NULL,
  estimated_distance_meters     INTEGER NOT NULL,
  estimated_duration_seconds    INTEGER NOT NULL,
  estimated_arrival_at          TIMESTAMPTZ NOT NULL,
  eta_confidence                TEXT NOT NULL
                                  CHECK (eta_confidence IN ('estimated', 'unavailable')),
  eta_status                    TEXT NOT NULL
                                  CHECK (eta_status IN (
                                    'on_track', 'at_risk', 'breached', 'unavailable'
                                  )),
  routing_provider              TEXT NOT NULL,
  route_polyline                TEXT NULL,
  computed_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_delivery_route_estimates_computed_at
  ON delivery_route_estimates (computed_at DESC);

COMMENT ON TABLE delivery_route_estimates IS
  'Latest route/ETA snapshot for a delivery. Recomputed on demand; no clinical data.';
