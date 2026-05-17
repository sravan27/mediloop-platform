/**
 * Operator provisioning: B2B supplier tenant + profile + staff membership.
 *
 * Idempotent — safe to rerun. Logs summary only (no secrets).
 *
 * Usage:
 *   deno task provision-supplier-tenant -- \
 *     --email user@example.com \
 *     --legal-name "Acme Wholesale SARL" \
 *     --membership-role supplier_admin \
 *     [--trading-name "Acme"] \
 *     [--tenant-id existing-uuid] \
 *     [--activate]
 *
 * Requires DATABASE_URL or TEST_DATABASE_URL (via shared env loader).
 */

import "../shared/config/env.ts";
import { postgresService } from "../shared/services/postgresService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MEMBERSHIP_ROLES = new Set(["supplier_admin", "supplier_staff"]);

interface CliArgs {
  email: string;
  legalName: string;
  tradingName: string | null;
  membershipRole: string;
  tenantId: string | null;
  activate: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const map = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--email" && argv[i + 1]) map.set("email", argv[++i]);
    else if (a === "--legal-name" && argv[i + 1]) map.set("legal-name", argv[++i]);
    else if (a === "--trading-name" && argv[i + 1]) {
      map.set("trading-name", argv[++i]);
    } else if (a === "--membership-role" && argv[i + 1]) {
      map.set("membership-role", argv[++i]);
    } else if (a === "--tenant-id" && argv[i + 1]) map.set("tenant-id", argv[++i]);
    else if (a === "--activate") map.set("activate", "true");
  }

  const email = (map.get("email") ?? "").trim().toLowerCase();
  const legalName = (map.get("legal-name") ?? "").trim();
  const membershipRole = (map.get("membership-role") ?? "supplier_admin")
    .trim()
    .toLowerCase();

  if (!email || !EMAIL_RE.test(email)) {
    throw new Error("Missing or invalid --email");
  }
  if (!legalName) throw new Error("Missing --legal-name");
  if (!MEMBERSHIP_ROLES.has(membershipRole)) {
    throw new Error(
      `--membership-role must be supplier_admin or supplier_staff (got ${membershipRole})`,
    );
  }

  const tenantId = map.get("tenant-id")?.trim() ?? null;
  if (tenantId && !UUID_RE.test(tenantId)) {
    throw new Error("Invalid --tenant-id UUID");
  }

  return {
    email,
    legalName,
    tradingName: map.get("trading-name")?.trim() || null,
    membershipRole,
    tenantId,
    activate: map.get("activate") === "true",
  };
}

async function findUserByEmail(email: string): Promise<{ id: string; role: string } | null> {
  const { rows } = await postgresService.query(
    `SELECT id::text AS id, role FROM auth.users WHERE lower(email) = lower($1) LIMIT 1`,
    [email],
  );
  if (!rows.length) return null;
  const row = rows[0] as { id: string; role: string };
  return { id: row.id, role: row.role };
}

async function ensureTenant(
  tenantId: string,
  displayName: string,
  ownerUserId: string,
): Promise<"created" | "exists"> {
  const existing = await postgresService.query(
    `SELECT id, tenant_type FROM public.tenants WHERE id = $1::uuid`,
    [tenantId],
  );
  if (existing.rows.length) {
    const tt = (existing.rows[0] as { tenant_type?: string }).tenant_type;
    if ((tt ?? "").toLowerCase() !== "supplier") {
      throw new Error(
        `Tenant ${tenantId} exists but tenant_type is "${tt ?? "null"}", expected supplier`,
      );
    }
    return "exists";
  }

  const schemaName = `tenant_${tenantId.replace(/-/g, "_")}`;
  await postgresService.query(
    `INSERT INTO public.tenants
       (id, name, schema, domain, is_active, created_at, updated_at, tenant_type)
     VALUES ($1, $2, $3, $4, true, NOW(), NOW(), 'supplier')`,
    [tenantId, displayName, schemaName, ownerUserId],
  );
  await postgresService.createTenantSchema(schemaName);
  return "created";
}

async function ensureSupplierProfile(
  tenantId: string,
  legalName: string,
  tradingName: string | null,
  activate: boolean,
): Promise<"created" | "exists" | "updated"> {
  const { rows } = await postgresService.query(
    `SELECT tenant_id, status FROM supplier_tenants WHERE tenant_id = $1::uuid`,
    [tenantId],
  );
  if (rows.length) {
    if (activate) {
      await postgresService.query(
        `UPDATE supplier_tenants
         SET status = 'active', legal_name = $2, trading_name = $3, updated_at = NOW()
         WHERE tenant_id = $1::uuid`,
        [tenantId, legalName, tradingName],
      );
      return "updated";
    }
    return "exists";
  }

  await postgresService.query(
    `INSERT INTO supplier_tenants (tenant_id, legal_name, trading_name, status)
     VALUES ($1, $2, $3, $4)`,
    [tenantId, legalName, tradingName, activate ? "active" : "pending"],
  );
  return "created";
}

async function ensureMembership(
  userId: string,
  tenantId: string,
  role: string,
): Promise<"created" | "exists"> {
  const { rows } = await postgresService.query(
    `SELECT id FROM public.user_tenants
     WHERE user_id = $1::uuid AND tenant_id = $2::uuid
     LIMIT 1`,
    [userId, tenantId],
  );
  if (rows.length) return "exists";

  const hasPrimary = await postgresService.query(
    `SELECT 1 FROM public.user_tenants WHERE user_id = $1::uuid AND is_primary = true LIMIT 1`,
    [userId],
  );
  const isPrimary = hasPrimary.rows.length === 0;

  await postgresService.query(
    `INSERT INTO public.user_tenants
       (user_id, tenant_id, role, is_active, is_primary, status, accepted_at, created_at, updated_at)
     VALUES ($1, $2, $3, true, $4, 'active', NOW(), NOW(), NOW())`,
    [userId, tenantId, role, isPrimary],
  );
  return "created";
}

async function syncGlobalRole(userId: string, membershipRole: string): Promise<void> {
  await postgresService.query(
    `UPDATE auth.users SET role = $2, updated_at = NOW() WHERE id = $1::uuid`,
    [userId, membershipRole],
  );
}

const args = parseArgs(Deno.args);

const user = await findUserByEmail(args.email);
if (!user) {
  console.error(`No auth.users row for email ${args.email}. Create the user first.`);
  Deno.exit(1);
}

const tenantId = args.tenantId ?? crypto.randomUUID();
const tenantLabel = args.tradingName ?? args.legalName;

const tenantOutcome = await ensureTenant(tenantId, tenantLabel, user.id);
const profileOutcome = await ensureSupplierProfile(
  tenantId,
  args.legalName,
  args.tradingName,
  args.activate,
);
const membershipOutcome = await ensureMembership(
  user.id,
  tenantId,
  args.membershipRole,
);
await syncGlobalRole(user.id, args.membershipRole);

console.log("Supplier provisioning complete:");
console.log(`  email: ${args.email}`);
console.log(`  user_id: ${user.id}`);
console.log(`  supplier_tenant_id: ${tenantId}`);
console.log(`  membership_role: ${args.membershipRole}`);
console.log(`  tenant: ${tenantOutcome}`);
console.log(`  supplier_profile: ${profileOutcome}`);
console.log(`  membership: ${membershipOutcome}`);
console.log(
  `  supplier_status: ${args.activate ? "active" : "pending (pass --activate to enable API)"}`,
);
