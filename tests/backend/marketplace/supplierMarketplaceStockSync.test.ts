/**
 * PR-6 — Supplier inventory → marketplace stock sync (integration smoke).
 *
 * Full table-driven scenario matrix lives in:
 *   tests/backend/marketplace/supplierStockScenarioMatrix.test.ts
 *   tests/utils/supplierStockScenarioHelpers.ts
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { TestDb } from "../../utils/testDb.ts";
import { TestServer } from "../../utils/testServer.ts";
import {
  simulateSupplierStockPayload,
  SUPPLIER_STOCK_SCENARIO_MATRIX,
} from "../../utils/supplierStockScenarioHelpers.ts";

const PORT = 8020;
const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const testServer = new TestServer(PORT);
const testDb = new TestDb();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const stockTest = (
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
].map((name) => join(REPO_ROOT, "backend/migrations", name));

async function applyMarketplaceMigrationsIfNeeded(): Promise<void> {
  for (const path of MIGRATIONS) {
    const name = path.split(/[/\\]/).pop() ?? path;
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

stockTest("Supplier stock sync - setup", async () => {
  await testDb.connect();
  await applyMarketplaceMigrationsIfNeeded();
  if (!(await tablesReady())) {
    console.warn("[supplier stock sync] supplier_marketplace_listings missing — skipping suite");
    return;
  }
  await testServer.start();
});

stockTest("Supplier stock sync - scenario matrix is exported for reuse", () => {
  assertEquals(SUPPLIER_STOCK_SCENARIO_MATRIX.length, 10);
  assertEquals(
    SUPPLIER_STOCK_SCENARIO_MATRIX.some((s) => s.id === "9-published-listing-stock-depletion"),
    true,
  );
});

stockTest("Supplier stock sync - simulateSupplierStockPayload smoke", async () => {
  if (!(await tablesReady())) return;

  const fixture = await simulateSupplierStockPayload(testDb, {
    availableQuantity: 25,
    availabilityStatus: "available",
  });
  assertEquals(fixture.payloadRejected, false);
  if (!fixture.payloadRejected) {
    assertEquals(fixture.appliedPayload.availabilityStatus, "available");
  }
});

stockTest("Supplier stock sync - teardown", async () => {
  await testServer.stop();
});
