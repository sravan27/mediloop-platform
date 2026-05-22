/**
 * UAT order lifecycle — read-only readiness smoke checks.
 *
 *   deno run -A backend/scripts/check-uat-order-lifecycle-readiness.ts
 *   deno run -A backend/scripts/check-uat-order-lifecycle-readiness.ts --skip-db
 *
 * Verifies migrations/tables, seed data presence, and env flags.
 * Does NOT write data (no --seed in this PR).
 */

import { loadEnvironment } from "../shared/config/envLoader.ts";
import { postgresService } from "../shared/services/postgresService.ts";
import {
  isRefillReminderSweepEnabled,
  refillReminderSweepCooldownDays,
} from "../modules/prescriptions/config/refillReminderSweepConfig.ts";
import { isSecuredRefillOnApproveEnabled } from "../modules/prescriptions/services/securedRefillPolicy.ts";
import { isLocalDevSignerEnabled } from "../modules/prescriptions/services/signing/LocalDevPrescriptionSigner.ts";

await loadEnvironment();

const skipDb = Deno.args.includes("--skip-db");

let failures = 0;
let warnings = 0;

const check = (label: string, ok: boolean, detail = "") => {
  const icon = ok ? "OK   " : "FAIL ";
  console.log(`  ${icon} ${label}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
};

const warn = (label: string, ok: boolean, detail = "") => {
  const icon = ok ? "OK   " : "WARN ";
  console.log(`  ${icon} ${label}${detail ? " — " + detail : ""}`);
  if (!ok) warnings++;
};

async function tableExists(name: string, schema = "public"): Promise<boolean> {
  const r = await postgresService.query(
    `SELECT 1 FROM information_schema.tables
      WHERE table_schema = $1 AND table_name = $2 LIMIT 1`,
    [schema, name],
  );
  return (r.rowCount ?? 0) > 0;
}

async function columnExists(
  table: string,
  column: string,
  schema = "public",
): Promise<boolean> {
  const r = await postgresService.query(
    `SELECT 1 FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = $2 AND column_name = $3 LIMIT 1`,
    [schema, table, column],
  );
  return (r.rowCount ?? 0) > 0;
}

async function countRows(sql: string): Promise<number> {
  const r = await postgresService.query(sql);
  const n = r.rows[0] as { c?: string | number };
  return Number(n?.c ?? 0);
}

// ---------------------------------------------------------------------------
// [1] Environment (always)
// ---------------------------------------------------------------------------
console.log("\n[1/6] Environment flags");
const devSigner = isLocalDevSignerEnabled();
console.log(
  `  INFO MEDILOOP_DEV_PRESCRIPTION_SIGNER=${
    Deno.env.get("MEDILOOP_DEV_PRESCRIPTION_SIGNER") ?? "(unset)"
  } → enabled=${devSigner}`,
);
warn(
  "dev prescription signer for local sign/secured UAT",
  devSigner,
  devSigner ? "" : "set MEDILOOP_DEV_PRESCRIPTION_SIGNER=1 for dev UAT",
);

const securedRefill = isSecuredRefillOnApproveEnabled();
console.log(
  `  INFO MEDILOOP_SECURED_REFILL_ON_APPROVE=${
    Deno.env.get("MEDILOOP_SECURED_REFILL_ON_APPROVE") ?? "(unset)"
  } → enabled=${securedRefill}`,
);

const sweepOn = isRefillReminderSweepEnabled();
console.log(
  `  INFO MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED=${
    Deno.env.get("MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED") ?? "(unset)"
  } → enabled=${sweepOn}`,
);
check(
  "refill reminder sweep off unless intentionally testing",
  !sweepOn,
  sweepOn ? "enabled — disable after reminder UAT" : "expected default",
);
console.log(
  `  INFO sweep cooldown_days=${refillReminderSweepCooldownDays()}`,
);
check(
  "outbox publisher not kill-switched",
  Deno.env.get("OUTBOX_PUBLISHER_DISABLED") !== "1",
  Deno.env.get("OUTBOX_PUBLISHER_DISABLED") === "1" ? "OUTBOX_PUBLISHER_DISABLED=1" : "",
);
console.log(
  `  INFO DATABASE_URL=${Deno.env.get("DATABASE_URL") ? "(set)" : "(missing)"}`,
);
console.log(
  `  INFO REDIS_HOST=${Deno.env.get("REDIS_HOST") ?? "(default localhost)"}`,
);

if (skipDb) {
  console.log("\n[2/6]–[6/6] Database checks skipped (--skip-db)");
  console.log(`\nDone. failures=${failures} warnings=${warnings}`);
  Deno.exit(failures > 0 ? 1 : 0);
}

const conn = Deno.env.get("TEST_DATABASE_URL") ??
  Deno.env.get("DATABASE_URL") ?? "";
if (!conn) {
  console.error("Set TEST_DATABASE_URL or DATABASE_URL (or pass --skip-db).");
  Deno.exit(1);
}

// ---------------------------------------------------------------------------
// [2] Core schema / migrations
// ---------------------------------------------------------------------------
console.log("\n[2/6] Schema — prescriptions, pharmacy, delivery");

const coreTables = [
  ["prescriptions", "public"],
  ["prescription_items", "public"],
  ["pharmacy_prescription_inbox", "public"],
  ["pharmacy_orders", "public"],
  ["pharmacy_stock_items", "public"],
  ["medication_catalog", "public"],
  ["recurring_prescription_plans", "public"],
  ["refill_requests", "public"],
  ["packages", "public"],
  ["deliveries", "public"],
  ["delivery_providers", "public"],
  ["delivery_provider_tenants", "public"],
  ["secured_prescription_artifacts", "public"],
  ["doctor_patient_connections", "public"],
  ["roles", "public"],
  ["tenants", "public"],
  ["user_tenants", "public"],
] as const;

for (const [table, schema] of coreTables) {
  check(`table ${schema}.${table}`, await tableExists(table, schema));
}

check(
  "column prescription_items.structured_dosage (103)",
  await columnExists("prescription_items", "structured_dosage"),
);
check(
  "column pharmacy_stock_items.medication_catalog_id (098)",
  await columnExists("pharmacy_stock_items", "medication_catalog_id"),
);
check(
  "column auth.users.preferred_pharmacy_tenant_id (077)",
  await columnExists("users", "preferred_pharmacy_tenant_id", "auth"),
);
check(
  "column refill_requests.review_status (105)",
  await columnExists("refill_requests", "review_status"),
);
check(
  "column recurring_prescription_plans.last_reminder_sent_at (104)",
  await columnExists("recurring_prescription_plans", "last_reminder_sent_at"),
);
check(
  "table patient_refill_reminder_settings (106)",
  await tableExists("patient_refill_reminder_settings"),
);

// ---------------------------------------------------------------------------
// [3] Catalog & stock data
// ---------------------------------------------------------------------------
console.log("\n[3/6] Seed data — catalog & stock");
const catalogCount = await countRows(
  `SELECT COUNT(*)::int AS c FROM medication_catalog WHERE is_active = true`,
);
warn("medication_catalog active rows", catalogCount > 0, `count=${catalogCount}`);

const stockCount = await countRows(
  `SELECT COUNT(*)::int AS c FROM pharmacy_stock_items`,
);
warn("pharmacy_stock_items rows", stockCount > 0, `count=${stockCount}`);

const linkedStock = await countRows(
  `SELECT COUNT(*)::int AS c FROM pharmacy_stock_items
    WHERE medication_catalog_id IS NOT NULL`,
);
warn(
  "stock rows linked to medication_catalog",
  linkedStock > 0,
  `linked=${linkedStock} / total=${stockCount}`,
);

// ---------------------------------------------------------------------------
// [4] Actor tenants
// ---------------------------------------------------------------------------
console.log("\n[4/6] Seed data — actors & relationships");

const doctorMemberships = await countRows(
  `SELECT COUNT(*)::int AS c FROM user_tenants ut
    JOIN tenants t ON t.id = ut.tenant_id
   WHERE ut.is_active = true AND ut.status = 'active'
     AND LOWER(ut.role) IN ('doctor', 'cabinet_owner', 'doctor_owner', 'veterinarian')
     AND COALESCE(LOWER(t.tenant_type), '') IN ('clinic', 'doctor_cabinet', 'hospital', '')`,
);
warn("active doctor-like membership", doctorMemberships > 0, `count=${doctorMemberships}`);

const patients = await countRows(
  `SELECT COUNT(*)::int AS c FROM user_tenants
    WHERE is_active = true AND status = 'active'
      AND LOWER(role) = 'patient'`,
);
warn("patient users with membership", patients > 0, `count=${patients}`);

const connections = await countRows(
  `SELECT COUNT(*)::int AS c FROM doctor_patient_connections
    WHERE LOWER(status) = 'active'`,
);
warn("active doctor_patient_connections", connections > 0, `count=${connections}`);

const pharmacyTenants = await countRows(
  `SELECT COUNT(*)::int AS c FROM tenants
    WHERE LOWER(tenant_type) = 'pharmacy' AND is_active IS NOT FALSE`,
);
warn("pharmacy tenants", pharmacyTenants > 0, `count=${pharmacyTenants}`);

const pharmacistMemberships = await countRows(
  `SELECT COUNT(*)::int AS c FROM user_tenants
    WHERE is_active = true AND status = 'active'
      AND LOWER(role) IN ('pharmacist', 'pharmacy_owner')`,
);
warn("pharmacist memberships", pharmacistMemberships > 0, `count=${pharmacistMemberships}`);

const preferredPharmacy = await countRows(
  `SELECT COUNT(*)::int AS c FROM auth.users
    WHERE preferred_pharmacy_tenant_id IS NOT NULL`,
);
warn(
  "patients with preferred_pharmacy_tenant_id",
  preferredPharmacy > 0,
  `count=${preferredPharmacy}`,
);

const deliveryLinks = await countRows(
  `SELECT COUNT(*)::int AS c FROM delivery_provider_tenants
    WHERE LOWER(status) = 'active'`,
);
warn("active delivery_provider_tenants", deliveryLinks > 0, `count=${deliveryLinks}`);

const deliveryRoles = await countRows(
  `SELECT COUNT(*)::int AS c FROM roles
    WHERE LOWER(name) IN ('delivery_admin', 'delivery_dispatcher', 'delivery_courier')
      AND has_dashboard = true`,
);
check("delivery workspace roles seeded", deliveryRoles >= 3, `found=${deliveryRoles}`);

// ---------------------------------------------------------------------------
// [5] Delivery roles in DB
// ---------------------------------------------------------------------------
console.log("\n[5/6] Delivery provider registry");
const providers = await countRows(
  `SELECT COUNT(*)::int AS c FROM delivery_providers WHERE LOWER(status) = 'active'`,
);
warn("active delivery_providers", providers > 0, `count=${providers}`);

// ---------------------------------------------------------------------------
// [6] Summary
// ---------------------------------------------------------------------------
console.log("\n[6/6] Summary");
console.log(
  "  Runbook: docs/uat/mediloop-order-lifecycle-uat.md",
);
console.log(
  "  Delivery provision: deno run -A backend/scripts/provision-delivery-workspace.ts",
);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  Deno.exit(1);
}
if (warnings > 0) {
  console.log(
    `\n${warnings} warning(s) — UAT may need manual seed/provision (see runbook §2).`,
  );
} else {
  console.log("\nAll checks passed.");
}
Deno.exit(0);
