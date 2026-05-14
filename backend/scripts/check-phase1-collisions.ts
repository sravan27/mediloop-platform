/**
 * One-shot diagnostic: list which Phase 1 table names already exist in the
 * target database. Helps decide whether to rename / namespace before applying.
 *
 * Usage: deno run -A scripts/check-phase1-collisions.ts
 */
import { loadEnvironment } from "../shared/config/envLoader.ts";
await loadEnvironment();

const PHASE_1 = [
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
  "medication_catalog",
  "domain_event_outbox",
];

const conn = Deno.env.get("TEST_DATABASE_URL") ?? Deno.env.get("DATABASE_URL") ?? "";
if (!conn) {
  console.error("Set TEST_DATABASE_URL or DATABASE_URL");
  Deno.exit(1);
}

const sql = `SELECT table_name FROM information_schema.tables
              WHERE table_schema='public'
                AND table_name IN (${PHASE_1.map((n) => `'${n}'`).join(",")})
              ORDER BY table_name`;

const cmd = new Deno.Command("psql", {
  args: ["--dbname=" + conn, "-At", "-c", sql],
  stdout: "piped",
  stderr: "piped",
});
const out = await cmd.output();
const stdout = new TextDecoder().decode(out.stdout).trim();
const stderr = new TextDecoder().decode(out.stderr).trim();

if (stderr) console.error(stderr);

const existing = stdout ? stdout.split(/\r?\n/) : [];
console.log(`\nPhase 1 tables already present in public: ${existing.length}/${PHASE_1.length}`);
for (const t of existing) console.log("  -", t);
if (existing.length === 0) console.log("  (none — clean slate)");
