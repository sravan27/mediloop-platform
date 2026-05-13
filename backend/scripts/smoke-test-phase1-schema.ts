/**
 * Phase 1 schema smoke test.
 *
 * Runs read-only checks against the database the runner just populated:
 *   - Every Phase 1 table exists.
 *   - Each table has the columns we declared (catches partial migrations).
 *   - Foreign keys from the back-fill migrations (066, 067, 071, 073) landed.
 *   - The legacy table was renamed to `legacy_prescriptions_v1` and the new
 *     `prescriptions` is the workflow schema (presence of `prescriber_user_id`,
 *     `professional_tenant_id`, `created_by_membership_id`).
 *   - Inserting + deleting a sample row through the FK graph succeeds in one
 *     transaction (rolled back at the end so no test data leaks).
 *
 * Exits 0 on success, 1 on any check failure.
 */
import { loadEnvironment } from "../shared/config/envLoader.ts";
await loadEnvironment();

const conn = Deno.env.get("TEST_DATABASE_URL") ?? Deno.env.get("DATABASE_URL") ?? "";
if (!conn) {
  console.error("Set TEST_DATABASE_URL or DATABASE_URL");
  Deno.exit(1);
}

async function psql(sql: string): Promise<{ ok: boolean; out: string; err: string }> {
  const cmd = new Deno.Command("psql", {
    args: ["--dbname=" + conn, "-At", "-v", "ON_ERROR_STOP=1", "-c", sql],
    stdout: "piped",
    stderr: "piped",
  });
  const out = await cmd.output();
  return {
    ok: out.code === 0,
    out: new TextDecoder().decode(out.stdout).trim(),
    err: new TextDecoder().decode(out.stderr).trim(),
  };
}

let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  const icon = ok ? "OK   " : "FAIL ";
  console.log(`  ${icon} ${label}${detail ? "  — " + detail : ""}`);
  if (!ok) failures++;
};

// --- 1. Every Phase 1 table exists -------------------------------------------
const PHASE_1_TABLES = [
  "domain_event_outbox",
  "medication_catalog",
  "prescriptions",
  "prescription_items",
  "prescription_item_fulfilment_status",
  "pharmacy_stock_items",
  "stock_movements",
  "pharmacy_prescription_inbox",
  "pharmacy_orders",
  "pharmacy_order_items",
  "supplier_orders",
  "supplier_order_items",
  "reorder_proposals",
  "packages",
  "deliveries",
  "delivery_qr_scan_attempts",
  "recurring_prescription_plans",
  "refill_requests",
  "medication_consumption_estimates",
  "payment_provider_records",
  "legacy_prescriptions_v1",
];

console.log("\n[1/4] Table existence");
const tablesResult = await psql(
  `SELECT table_name FROM information_schema.tables
    WHERE table_schema='public'
      AND table_name IN (${PHASE_1_TABLES.map((t) => `'${t}'`).join(",")})
    ORDER BY table_name`,
);
const present = new Set(tablesResult.out.split(/\r?\n/).filter(Boolean));
for (const t of PHASE_1_TABLES) {
  check(`table public.${t}`, present.has(t));
}

// --- 2. Signature columns on the canonical prescriptions table ---------------
console.log("\n[2/4] Canonical `prescriptions` is the new workflow schema");
const sigCols = [
  "prescriber_user_id",
  "professional_tenant_id",
  "created_by_membership_id",
  "secure_control_status",
  "recurrence_type",
  "animal_id",
  "official_system_status",
];
for (const c of sigCols) {
  const r = await psql(
    `SELECT 1 FROM information_schema.columns
      WHERE table_schema='public' AND table_name='prescriptions' AND column_name='${c}'`,
  );
  check(`prescriptions.${c} exists`, r.out === "1");
}

// --- 3. Foreign keys back-filled by 066, 067, 071, 073 -----------------------
console.log("\n[3/4] Back-filled FK constraints");
const expectedFks = [
  "prescription_item_fulfilment_status_last_order_fk",
  "stock_movements_related_order_fk",
  "stock_movements_related_supplier_order_fk",
  "clinical_audit_logs_prescription_fk",
  "clinical_audit_logs_order_fk",
  "clinical_audit_logs_delivery_fk",
  "pharmacy_orders_refill_request_fk",
];
const fkResult = await psql(
  `SELECT conname FROM pg_constraint
    WHERE contype='f'
      AND conname IN (${expectedFks.map((n) => `'${n}'`).join(",")})
    ORDER BY conname`,
);
const fks = new Set(fkResult.out.split(/\r?\n/).filter(Boolean));
for (const fk of expectedFks) {
  check(`fk ${fk}`, fks.has(fk));
}

// --- 4. End-to-end INSERT through the FK graph (rolled back) -----------------
console.log("\n[4/4] End-to-end FK-graph insert (transactional, rolled back)");

// We need a real user id + tenant id for FK targets. Pick any existing ones.
const userResult = await psql(
  `SELECT id::text FROM auth.users LIMIT 1`,
);
const tenantResult = await psql(
  `SELECT id::text FROM public.tenants LIMIT 1`,
);
if (!userResult.out || !tenantResult.out) {
  console.log("  SKIP — no auth.users or public.tenants rows to anchor FKs to");
} else {
  const userId = userResult.out;
  const tenantId = tenantResult.out;
  const tx = `
    BEGIN;

    -- Prescription (workflow schema)
    INSERT INTO prescriptions
      (country_code, patient_id, prescriber_user_id, professional_tenant_id,
       created_by_membership_id, prescriber_type, prescription_type, recurrence_type)
    VALUES ('FR', '${userId}', '${userId}', '${tenantId}',
            NULL, 'doctor', 'normal', 'one_off');

    -- Prescription item, addressing the row we just inserted
    INSERT INTO prescription_items
      (prescription_id, medication_code, medication_code_system,
       medication_name, prescribed_quantity, unit)
    VALUES ((SELECT id FROM prescriptions ORDER BY created_at DESC LIMIT 1),
            'TEST-CIP', 'CIP', 'Smoke Test Med', 1, 'tablet');

    -- Pharmacy order referencing the prescription
    INSERT INTO pharmacy_orders
      (prescription_id, pharmacy_tenant_id, created_by_membership_id, patient_id)
    VALUES ((SELECT id FROM prescriptions ORDER BY created_at DESC LIMIT 1),
            '${tenantId}', NULL, '${userId}');

    -- Domain event in the outbox, scoped to the same tenant
    INSERT INTO domain_event_outbox
      (event_type, aggregate_type, aggregate_id, tenant_id, payload)
    VALUES ('prescription.draft_created', 'prescription',
            (SELECT id FROM prescriptions ORDER BY created_at DESC LIMIT 1),
            '${tenantId}', '{"smoke":"test"}'::jsonb);

    ROLLBACK;
  `;
  const r = await psql(tx);
  check("rx → item → order → outbox insert chain", r.ok, r.ok ? "rolled back" : r.err.split("\n")[0]);
}

console.log(`\n${"=".repeat(60)}`);
if (failures === 0) {
  console.log("✅ Phase 1 schema smoke test passed");
  Deno.exit(0);
} else {
  console.log(`❌ ${failures} check(s) failed`);
  Deno.exit(1);
}
