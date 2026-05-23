# Delivery routing and ETA foundation

## Purpose

Provide traffic-independent route distance, duration, and estimated arrival for active deliveries without multi-stop optimization or auto-dispatch.

## Provider abstraction

`DeliveryRoutingProvider` (`backend/modules/prescriptions/services/routing/`):

- `getRoute(origin, destination)` → distance, duration, polyline (optional), arrival timestamp
- Factory: `createDeliveryRoutingProvider()`

### Environment

| Variable | Values | Default |
|----------|--------|---------|
| `DELIVERY_ROUTING_PROVIDER` | `mock` \| `osrm` | `mock` |
| `OSRM_BASE_URL` | e.g. `https://router.project-osrm.org` | required when provider is `osrm` |

If `osrm` is selected but `OSRM_BASE_URL` is unset, the server falls back to **mock** with a console warning.

### Mock provider

Haversine distance + ~30 km/h average speed. Used in dev when coordinates are missing from metadata (Luxembourg defaults in non-production).

### OSRM provider

Calls `GET {OSRM_BASE_URL}/route/v1/driving/{lng1},{lat1};{lng2},{lat2}?overview=full&geometries=polyline`.

Failures never block delivery workflow — persisted row with `eta_confidence: unavailable`.

## Storage

`delivery_route_estimates` (migration 111) — one row per delivery, upserted on demand.

Coordinates are read from package/delivery metadata keys:

- `pickupLatitude` / `pickupLongitude` (or `pharmacyLatitude`, …)
- `deliveryLatitude` / `deliveryLongitude` (or `destinationLatitude`, …)

## ETA vs SLA

`eta_status` compares `estimated_arrival_at` to `deliveries.promised_by`:

- **on_track** — ETA comfortably before promised time
- **at_risk** — ETA within 15 minutes of promised time (configurable later via `ETA_AT_RISK_BUFFER_MS`)
- **breached** — ETA after promised time
- **unavailable** — no route or no SLA

Existing `sla.slaStatus` on operational views remains; ETA status is additive for routing context.

## API

| Audience | Endpoint |
|----------|----------|
| Provider workspace | `GET /api/delivery/orders/:deliveryId/route-estimate` (`?refresh=1` optional) |
| Patient | `GET /api/patient/deliveries/:deliveryId/tracking` includes `eta` summary |
| Detail | `GET /api/delivery/orders/:deliveryId` includes cached `routeEstimate` |

Recompute triggers (lightweight):

- Dispatcher/courier opens route-estimate (stale > 10 min)
- Courier location update (at most every 5 min)
- First patient tracking load if no estimate

## Privacy

Routing/ETA payloads are logistics-only. No medication, prescription, diagnosis, or adherence fields. Patient view does not expose full navigation polyline history.

## Deferred (later PRs)

- Multi-stop route optimization and batching
- Fleet balancing / AI dispatch ranking
- Traffic-aware ETA (Google/Mapbox paid APIs)
- WebSocket ETA push (polling for now)
- External carrier tracking integration

## Future: assisted dispatch

The same provider abstraction can rank candidate couriers by `getRoute(pharmacy, patient)` duration without changing assignment rules (human-confirmed assignment stays).
