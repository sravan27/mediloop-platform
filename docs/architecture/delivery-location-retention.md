# Delivery location updates — retention

`delivery_location_updates` stores append-only GPS samples while a courier has started live tracking on an active delivery.

## Cleanup (future job, not in PR 110)

- Delete rows older than **90 days** (configurable) on a nightly schedule.
- Optionally delete all rows for deliveries in terminal status (`delivered`, `failed`, `returned_to_pharmacy`) after **7 days**.
- `ON DELETE CASCADE` from `deliveries` removes history when a delivery row is removed.

## Real-time broadcast

WebSocket fan-out for `delivery.location_updated` is deferred. Clients poll:

- `GET /api/delivery/orders/:deliveryId/location/latest` (provider workspace)
- `GET /api/patient/deliveries/:deliveryId/tracking` (patient — latest point only)
