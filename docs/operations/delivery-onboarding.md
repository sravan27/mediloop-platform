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

## API keys (external scan path)

Courier JWT scan (`POST /api/delivery/scan/courier`) is preferred for UAT. External carrier integrations continue to use `POST /api/delivery/scan` with `x-delivery-provider-key` once keys are minted.
