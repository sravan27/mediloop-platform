/**
 * Provision a delivery_partner tenant linked to delivery_providers.
 *
 *   deno run -A backend/scripts/provision-delivery-workspace.ts \
 *     --provider-name "Mediloop Couriers" \
 *     --tenant-name "Mediloop Couriers HQ" \
 *     --user-email courier@example.com \
 *     --membership-role delivery_admin
 */

import { parse } from "https://deno.land/std@0.224.0/flags/mod.ts";
import { postgresService } from "../shared/services/postgresService.ts";

const MEMBERSHIP_ROLES = new Set([
  "delivery_admin",
  "delivery_dispatcher",
  "delivery_courier",
]);

const args = parse(Deno.args);
const providerName = args["provider-name"] ?? "Delivery Partner";
const tenantName = args["tenant-name"] ?? providerName;
const userEmail = args["user-email"];
const membershipRole = (args["membership-role"] ?? "delivery_admin") as string;

if (!userEmail) {
  console.error("--user-email is required");
  Deno.exit(1);
}
if (!MEMBERSHIP_ROLES.has(membershipRole)) {
  console.error(
    `--membership-role must be one of: ${[...MEMBERSHIP_ROLES].join(", ")}`,
  );
  Deno.exit(1);
}

const userResult = await postgresService.query(
  `SELECT id FROM auth.users WHERE email = $1 LIMIT 1`,
  [userEmail],
);
if (!userResult.rows.length) {
  console.error(`No auth.users row for ${userEmail}`);
  Deno.exit(1);
}
const userId = (userResult.rows[0] as { id: string }).id;

const providerResult = await postgresService.query(
  `INSERT INTO delivery_providers (
     name, status, legal_name, trading_name, onboarding_status
   )
   VALUES ($1, 'active', $1, $1, 'pending')
   RETURNING id::text AS id`,
  [providerName],
);
const providerId = (providerResult.rows[0] as { id: string }).id;

const schema = `delivery_${providerId.replace(/-/g, "").slice(0, 12)}`;
const tenantResult = await postgresService.query(
  `INSERT INTO public.tenants (name, schema, tenant_type, is_active)
   VALUES ($1, $2, 'delivery_partner', true)
   RETURNING id::text AS id`,
  [tenantName, schema],
);
const tenantId = (tenantResult.rows[0] as { id: string }).id;

await postgresService.query(
  `INSERT INTO delivery_provider_tenants (tenant_id, delivery_provider_id, status)
   VALUES ($1::uuid, $2::uuid, 'active')
   ON CONFLICT (tenant_id) DO UPDATE SET
     delivery_provider_id = EXCLUDED.delivery_provider_id,
     status = 'active'`,
  [tenantId, providerId],
);

const membershipResult = await postgresService.query(
  `INSERT INTO public.user_tenants (user_id, tenant_id, role, status, is_active, is_primary)
   VALUES ($1::uuid, $2::uuid, $3, 'active', true, false)
   RETURNING id::text AS id`,
  [userId, tenantId, membershipRole],
);

console.log(
  JSON.stringify(
    {
      deliveryProviderId: providerId,
      tenantId,
      membershipId: (membershipResult.rows[0] as { id: string }).id,
      membershipRole,
      dashboardRoute: "/delivery/orders",
    },
    null,
    2,
  ),
);
