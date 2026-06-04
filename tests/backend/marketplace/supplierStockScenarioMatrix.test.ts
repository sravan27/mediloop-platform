/**
 * PR-6 — Table-driven supplier stock payload scenario matrix (integration).
 *
 * Reuses `simulateSupplierStockPayload` from tests/utils/supplierStockScenarioHelpers.ts
 * for future CSV / webhook / ERP / checkout tests.
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { TestDb } from "../../utils/testDb.ts";
import { TestServer } from "../../utils/testServer.ts";
import {
  normalizeSupplierStockPayload,
  runSupplierStockScenarioCase,
  SUPPLIER_STOCK_SCENARIO_MATRIX,
} from "../../utils/supplierStockScenarioHelpers.ts";

const PORT = 8021;
const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const testServer = new TestServer(PORT);
const testDb = new TestDb();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const matrixTest = (
  name: string,
  fn: (t: Deno.TestContext) => void | Promise<void>,
) =>
  Deno.test({
    name,
    ignore: !hasDatabaseUrl,
    sanitizeResources: false,
    sanitizeOps: false,
  }, fn);

async function tablesReady(): Promise<boolean> {
  const rows = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_name = 'supplier_marketplace_listings'
     ) AS ok`,
  );
  return Boolean(rows[0]?.ok);
}

const MIGRATIONS = [
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_138_marketplace_carts.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

async function applyMarketplaceMigrationsIfNeeded(): Promise<void> {
  for (const path of MIGRATIONS) {
    const name = path.split(/[/\\]/).pop() ?? path;
    if (name.includes("138")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = 'marketplace' AND table_name = 'carts'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(await Deno.readTextFile(path));
      continue;
    }
    if (name.includes("136")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM public.roles WHERE name = 'marketplace_customer'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(await Deno.readTextFile(path));
      continue;
    }
    if (name.includes("135")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = 'marketplace' AND table_name = 'customer_profiles'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(await Deno.readTextFile(path));
    }
  }
}

matrixTest("Supplier stock scenario matrix - setup", async () => {
  await testDb.connect();
  await applyMarketplaceMigrationsIfNeeded();
  if (!(await tablesReady())) {
    console.warn(
      "[supplier stock matrix] supplier_marketplace_listings missing — skipping suite",
    );
    return;
  }
  await testServer.start();
});

Deno.test("normalizeSupplierStockPayload rejects negative quantity", () => {
  const result = normalizeSupplierStockPayload({
    availableQuantity: -1,
    availabilityStatus: "available",
  });
  assertEquals(result.ok, false);
  if (!result.ok) {
    assertEquals(result.code, "invalid_available_quantity");
  }
});

Deno.test("normalizeSupplierStockPayload exact mode preserves status/qty conflict", () => {
  const result = normalizeSupplierStockPayload({
    availableQuantity: 50,
    availabilityStatus: "out_of_stock",
    writeMode: "exact",
  });
  assertEquals(result.ok, true);
  if (result.ok) {
    assertEquals(result.normalized.availableQuantity, 50);
    assertEquals(result.normalized.availabilityStatus, "out_of_stock");
  }
});

for (const scenario of SUPPLIER_STOCK_SCENARIO_MATRIX) {
  matrixTest(
    `Supplier stock scenario: ${scenario.id} — ${scenario.description}`,
    async () => {
      if (!(await tablesReady())) return;
      await runSupplierStockScenarioCase(
        testDb,
        testServer.getBaseUrl(),
        scenario,
      );
    },
  );
}

matrixTest("Supplier stock scenario matrix - teardown", async () => {
  await testServer.stop();
});
