/**
 * Apply migration_079 + migration_080 (pharmacy basket / payment lock) on dev.
 *
 *   cd backend && MEDILOOP_IGNORE_TEST_DATABASE_URL=1 deno run -A scripts/apply-pharmacy-order-basket-migrations.ts
 */
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { postgresService } from "../shared/services/postgresService.ts";

await loadEnvironment();

const scriptDir = dirname(fromFileUrl(import.meta.url));
const migrationsDir = join(scriptDir, "..", "migrations");

const files = [
  "migration_079_pharmacy_order_basket.sql",
  "migration_080_pharmacy_order_payment_lock.sql",
] as const;

const check = await postgresService.query(
  `SELECT column_name
     FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'pharmacy_orders'
      AND column_name = 'assembled_at'`,
);

if (check.rows.length > 0) {
  console.log("pharmacy_orders.assembled_at already exists — skipping 079/080.");
  Deno.exit(0);
}

for (const name of files) {
  const path = join(migrationsDir, name);
  const sql = await Deno.readTextFile(path);
  console.log(`Applying ${name}...`);
  await postgresService.query(sql);
}

const after = await postgresService.query(
  `SELECT column_name
     FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'pharmacy_orders'
      AND column_name IN ('assembled_at', 'locked_for_payment_at')
    ORDER BY column_name`,
);
console.log(
  "Done. pharmacy_orders columns:",
  after.rows.map((r) => r.column_name).join(", ") || "(none — check errors above)",
);
