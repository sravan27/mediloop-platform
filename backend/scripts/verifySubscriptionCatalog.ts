#!/usr/bin/env -S deno run -A
/**
 * Verify subscription catalog migrations + seed data on the connected Postgres DB.
 *
 * Run from repo root:
 *   deno task -c backend/deno.json verify-subscription-catalog
 *
 * Uses TEST_DATABASE_URL (.env.test) unless MEDILOOP_IGNORE_TEST_DATABASE_URL=1
 * and DATABASE_URL_DEV / DATABASE_URL from backend/.env.development.
 */

import { load } from "@std/dotenv";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.208.0/path/mod.ts";

const scriptDir = dirname(fromFileUrl(import.meta.url));
const backendDir = join(scriptDir, "..");

await load({ envPath: join(backendDir, ".env.development"), export: true }).catch(
  () => ({}),
);
try {
  const testVars = await load({
    envPath: fromFileUrl(new URL("../../.env.test", import.meta.url)),
  }) as Record<string, string>;
  for (const [k, v] of Object.entries(testVars)) {
    if (v && !Deno.env.get(k)) Deno.env.set(k, v);
  }
} catch {
  /* optional */
}

const { postgresService } = await import("../shared/services/postgresService.ts");

type CountRow = { n: string };

async function tableExists(name: string): Promise<boolean> {
  const r = await postgresService.query<{ exists: boolean }>(
    `SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = $1
    ) AS exists`,
    [name],
  );
  return Boolean(r.rows[0]?.exists);
}

async function countTable(name: string): Promise<number> {
  const r = await postgresService.query<CountRow>(
    `SELECT COUNT(*)::text AS n FROM public.${name}`,
  );
  return Number(r.rows[0]?.n ?? 0);
}

const REQUIRED_TABLES = [
  "features",
  "services",
  "plans",
  "plan_features",
  "plan_services",
  "subscriptions",
  "plan_marketing_items",
] as const;

const EXPECTED_ROLES = [
  "patient",
  "doctor",
  "pharmacist",
  "clinic",
] as const;

let failed = false;

console.log("\n=== Subscription catalog verification ===\n");

for (const table of REQUIRED_TABLES) {
  const exists = await tableExists(table);
  if (!exists) {
    console.error(`❌ Missing table: public.${table}`);
    failed = true;
    continue;
  }
  const n = await countTable(table);
  const ok = n > 0 || table === "subscriptions";
  console.log(`${ok ? "✅" : "⚠️ "} ${table}: ${n} row(s)`);
  if (!ok && table !== "subscriptions") {
    failed = true;
  }
}

const roleCounts = await postgresService.query<{ role: string; n: string }>(
  `SELECT COALESCE(metadata->>'target_role', '(none)') AS role, COUNT(*)::text AS n
   FROM public.plans
   WHERE status = 'active' AND is_public = true
   GROUP BY 1
   ORDER BY 1`,
);

console.log("\nActive public plans by target_role:");
if (roleCounts.rows.length === 0) {
  console.error("❌ No active public plans — run seed-subscription-system then seed-subscription-plans-xlsx");
  failed = true;
} else {
  for (const row of roleCounts.rows) {
    console.log(`   ${row.role}: ${row.n}`);
  }

  const planNames = await postgresService.query<{
    role: string;
    key: string;
    name: string;
    price: string | null;
  }>(
    `SELECT COALESCE(metadata->>'target_role', '(none)') AS role,
            key,
            name,
            monthly_price_cents::text AS price
     FROM public.plans
     WHERE status = 'active' AND is_public = true
     ORDER BY role, display_order, name`,
  );
  console.log("\nPlan keys (check for duplicate role prefixes, e.g. doctor_doctor):");
  for (const row of planNames.rows) {
    const euros = row.price != null ? ` €${(Number(row.price) / 100).toFixed(2)}/mo` : "";
    console.log(`   [${row.role}] ${row.key} — ${row.name}${euros}`);
  }
  const doctorKeys = planNames.rows.filter((r) => r.role === "doctor");
  if (doctorKeys.length > 0 && doctorKeys.length < 4) {
    console.warn(
      `\n⚠️  Expected ~4 doctor tiers from workbook — found ${doctorKeys.length}. ` +
        `Re-run seed-subscription-plans-xlsx (parser must read the "Plan" column, not "Role").`,
    );
  }
  for (const role of EXPECTED_ROLES) {
    const found = roleCounts.rows.some((r) => r.role === role);
    if (!found) {
      console.warn(`⚠️  No plans for role "${role}" (workbook seed may be missing)`);
    }
  }
}

if (await tableExists("plan_marketing_items")) {
  const marketing = await postgresService.query<CountRow>(
    `SELECT COUNT(*)::text AS n FROM public.plan_marketing_items`,
  );
  const marketingN = Number(marketing.rows[0]?.n ?? 0);
  if (marketingN === 0) {
    console.warn(
      "\n⚠️  plan_marketing_items is empty — run migration_031 and seed-subscription-plans-xlsx",
    );
  } else {
    console.log(`\n✅ plan_marketing_items: ${marketingN} row(s)`);
  }
}

if (Deno.env.get("SKIP_API_SMOKE") === "1") {
  console.log("\nAPI smoke skipped (SKIP_API_SMOKE=1)");
} else {
  console.log("\nAPI smoke (optional): GET /api/subscriptions/plans?role=doctor");
  const apiBase = Deno.env.get("API_BASE") ?? "http://localhost:8000";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);
  try {
    const res = await fetch(
      `${apiBase}/api/subscriptions/plans?role=doctor`,
      { signal: controller.signal },
    );
    const body = await res.json() as { success?: boolean; plans?: unknown[] };
    if (res.ok && body.success && Array.isArray(body.plans)) {
      console.log(`✅ API returned ${body.plans.length} doctor plan(s)`);
    } else {
      console.warn(`⚠️  API ${res.status} — start backend or check route`);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.warn(`⚠️  API not reachable (${msg}) — DB checks above are still valid`);
  } finally {
    clearTimeout(timeout);
  }
}

console.log("\nIf migrations are missing, apply in order:");
console.log("  1. migration_015a_rename_legacy_catalog_tables.sql (only if legacy tables)");
console.log("  2. migration_015_subscription_catalog.sql");
console.log("  3. migration_016_plan_junctions_repoint.sql (only if needed)");
console.log("  4. migration_031_plan_marketing_items.sql");
console.log("\nThen seed:");
console.log("  deno task seed-subscription-system");
console.log("  deno task seed-subscription-plans-xlsx\n");

await postgresService.close();

if (failed) {
  console.log("\nCatalog verification failed.\n");
  Deno.exit(1);
}
console.log("Catalog verification passed.\n");
Deno.exit(0);
