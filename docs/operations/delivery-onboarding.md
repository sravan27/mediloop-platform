# Delivery company onboarding (provision-based)

Public self-registration is **not** enabled. Onboard delivery partners with the provision script after migration `108` is applied.

## Steps

1. Apply migrations through `migration_108_delivery_chain_of_custody_foundation.sql`.
2. Ensure the admin user exists in `auth.users`.
3. Run:

```bash
deno run -A backend/scripts/provision-delivery-workspace.ts \
  --provider-name "Acme Couriers SARL" \
  --tenant-name "Acme Couriers HQ" \
  --user-email admin@acme.example \
  --membership-role delivery_admin
```

4. Log in as the delivery admin, open **Delivery workspace**, acknowledge the partner policy (`docs/operations/delivery-partner-policy.md`).
5. Add couriers under **Drivers** (`/delivery/drivers`) — each must already have a Mediloop account (same email).
6. Assign deliveries to an active courier; the courier must **confirm assignment** before pharmacy handover.

## Provider profile fields (database)

Stored on `delivery_providers`: `legal_name`, `trading_name`, `contact_email`, `contact_phone`, `business_registration_number`, `operating_countries`, `service_areas`, `onboarding_status`, `policy_accepted_at`, `policy_accepted_by_user_id`, `policy_version`.

Update profile fields via SQL or a future admin UI.

## Live GPS tracking (migration 110)

Apply after migrations 107–109:

```powershell
$env:MEDILOOP_IGNORE_TEST_DATABASE_URL = "1"
deno run -A backend/scripts/apply-delivery-location-migration.ts
```

- Courier: confirm assignment → **Start live tracking** on delivery detail (browser geolocation).
- Dispatcher: delivery detail polls `GET /api/delivery/orders/:id/location/latest` (15s).
- Patient: order status → **Track live delivery** → `GET /api/patient/deliveries/:id/tracking` (latest point only).

WebSocket fan-out is documented in `docs/architecture/delivery-location-retention.md` (next step).

## API keys (external scan path)

Courier JWT scan (`POST /api/delivery/scan/courier`) is preferred for UAT. External carrier integrations continue to use `POST /api/delivery/scan` with `x-delivery-provider-key` once keys are minted.

## Focused tests (delivery PRs)

```bash
cd backend && deno task test-delivery
```

Dashboard (delivery nav / layout):

```bash
cd apps/dashboard && npx vitest run src/components/sidebar/delivery src/components/delivery src/pages/delivery
```

Full backend without Resend-heavy auth tests: `deno task test-backend-no-email`.
