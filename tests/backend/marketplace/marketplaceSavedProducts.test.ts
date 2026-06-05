/**
 * PR-15 — Marketplace saved product lists (wishlists).
 */

import {
  assert,
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import {
  MarketplaceSavedProductError,
  MarketplaceSavedProductService,
  _resetMarketplaceSavedProductServiceForTests,
} from "../../../backend/modules/marketplace/services/marketplaceSavedProductService.ts";
import { DEFAULT_FAVORITES_LIST_NAME } from "../../../backend/modules/marketplace/types/savedProductList.ts";
import { TestDb } from "../../utils/testDb.ts";

const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");

const MIGRATIONS = [
  "migration_135_marketplace_customer_foundation.sql",
  "migration_136_marketplace_customer_auth_seed.sql",
  "migration_146_marketplace_saved_products.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();
const savedService = new MarketplaceSavedProductService();

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const savedTest = (
  name: string,
  fn: (t: Deno.TestContext) => void | Promise<void>,
) =>
  Deno.test({
    name,
    ignore: !hasDatabaseUrl,
    sanitizeResources: false,
    sanitizeOps: false,
  }, fn);

async function tableExists(schema: string, table: string): Promise<boolean> {
  const rows = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = $1 AND table_name = $2
     ) AS ok`,
    [schema, table],
  );
  return Boolean(rows[0]?.ok);
}

async function applyMigrationsIfNeeded(): Promise<void> {
  for (const path of MIGRATIONS) {
    const name = path.split(/[/\\]/).pop() ?? path;
    const sql = await Deno.readTextFile(path);
    if (name.includes("146")) {
      if (!(await tableExists("marketplace", "saved_product_lists"))) {
        await testDb.query(sql);
      }
      continue;
    }
    if (name.includes("136")) {
      const ok = await testDb.query<{ ok: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM public.roles WHERE name = 'marketplace_customer'
         ) AS ok`,
      );
      if (!ok[0]?.ok) await testDb.query(sql);
      continue;
    }
    if (name.includes("135")) {
      if (!(await tableExists("marketplace", "customer_profiles"))) {
        await testDb.query(sql);
      }
    }
  }
}

async function createBuyer(): Promise<{ userId: string; profileId: string }> {
  const email = `saved-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword("SavedTest!@#456");

  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, 'Saved Shopper', 'patient', r.id, true, true
     FROM public.roles r WHERE r.name = 'patient' LIMIT 1
     RETURNING id::text AS id`,
    [email, hash],
  );
  const userId = users[0].id;

  const profiles = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.customer_profiles (user_id, profile_origin, display_name)
     VALUES ($1::uuid, 'public_signup', 'Saved Shopper')
     RETURNING id::text AS id`,
    [userId],
  );

  return { userId, profileId: profiles[0].id };
}

async function seedPublicListing(): Promise<string> {
  const tenantRows = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (name, schema, domain, tenant_type, is_active)
     VALUES ($1, $2, $3, 'pharmacy', true)
     RETURNING id::text AS id`,
    [
      `Saved Test Pharmacy ${Date.now()}`,
      `pharm_saved_${Date.now()}`,
      `saved-test-${Date.now()}.internal`,
    ],
  );
  const tenantId = tenantRows[0].id;

  const stockRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_stock_items (
       pharmacy_tenant_id, medication_code, medication_code_system, medication_name,
       quantity_available, availability_status, sale_price
     ) VALUES ($1::uuid, 'SAVED-001', 'internal', 'Saved Test Product', 10, 'in_stock', 12.50)
     RETURNING id::text AS id`,
    [tenantId],
  );

  const listingRows = await testDb.query<{ id: string }>(
    `INSERT INTO pharmacy_marketplace_listings (
       pharmacy_tenant_id, stock_item_id, regulatory_type, public_title, public_price,
       currency, status, visibility, compliance_status, is_publicly_visible, published_at
     ) VALUES ($1::uuid, $2::uuid, 'parapharmacy', 'Saved Test Listing', 12.50, 'EUR',
       'published', 'public', 'eligible', true, now())
     RETURNING id::text AS id`,
    [tenantId, stockRows[0].id],
  );

  return listingRows[0].id;
}

async function cleanupUser(userId: string): Promise<void> {
  await testDb.execute(
    `DELETE FROM marketplace.saved_product_items
     WHERE list_id IN (
       SELECT id FROM marketplace.saved_product_lists
       WHERE customer_profile_id IN (
         SELECT id FROM marketplace.customer_profiles WHERE user_id = $1::uuid
       )
     )`,
    [userId],
  );
  await testDb.execute(
    `DELETE FROM marketplace.saved_product_lists
     WHERE customer_profile_id IN (
       SELECT id FROM marketplace.customer_profiles WHERE user_id = $1::uuid
     )`,
    [userId],
  );
  await testDb.execute(
    `DELETE FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
    [userId],
  );
  await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
}

savedTest("Marketplace saved products - setup", async () => {
  await testDb.connect();
  await applyMigrationsIfNeeded();
  _resetMarketplaceSavedProductServiceForTests();
});

savedTest("first save creates default Favorites list", async () => {
  const { userId } = await createBuyer();
  const listingId = await seedPublicListing();

  const defaultList = await savedService.ensureDefaultList(userId);
  assertEquals(defaultList.name, DEFAULT_FAVORITES_LIST_NAME);
  assertEquals(defaultList.isDefault, true);

  await savedService.saveListing(userId, listingId);
  const state = await savedService.getListingSaveState(userId, listingId);
  assertEquals(state.saved, true);

  await cleanupUser(userId);
});

savedTest("customer can create custom list", async () => {
  const { userId } = await createBuyer();
  const { list } = await savedService.createList(userId, {
    name: "Gift ideas",
    description: "For later",
  });
  assertEquals(list.name, "Gift ideas");
  assertEquals(list.isDefault, false);

  await cleanupUser(userId);
});

savedTest("duplicate list name rejected", async () => {
  const { userId } = await createBuyer();
  await savedService.createList(userId, { name: "Duplicates" });

  await assertRejects(
    () => savedService.createList(userId, { name: "Duplicates" }),
    MarketplaceSavedProductError,
    "already exists",
  );

  await cleanupUser(userId);
});

savedTest("save listing is idempotent", async () => {
  const { userId } = await createBuyer();
  const listingId = await seedPublicListing();
  const first = await savedService.saveListing(userId, listingId);
  const second = await savedService.addItem(
    userId,
    first.listId,
    { listingId },
  );
  assertEquals(second.created, false);

  await cleanupUser(userId);
});

savedTest("customer cannot access another customer list", async () => {
  const a = await createBuyer();
  const b = await createBuyer();
  const { list } = await savedService.createList(a.userId, { name: "Private" });

  await assertRejects(
    () => savedService.listItems(b.userId, list.id),
    MarketplaceSavedProductError,
    "not found",
  );

  await cleanupUser(a.userId);
  await cleanupUser(b.userId);
});

savedTest("non-savable prescription-like listing blocked", async () => {
  const { userId } = await createBuyer();
  const listingId = await seedPublicListing();
  await testDb.execute(
    `UPDATE pharmacy_marketplace_listings
     SET regulatory_type = 'prescription_required', compliance_status = 'blocked_rx',
         is_publicly_visible = false
     WHERE id = $1::uuid`,
    [listingId],
  );

  await assertRejects(
    () => savedService.saveListing(userId, listingId),
    MarketplaceSavedProductError,
    "not available",
  );

  await cleanupUser(userId);
});

savedTest("saved list response exposes no private seller or customer ids", async () => {
  const { userId } = await createBuyer();
  const listingId = await seedPublicListing();
  const { lists } = await savedService.listLists(userId);
  const json = JSON.stringify(lists);
  assert(!json.includes("seller_tenant"));
  assert(!json.includes("customer_profile"));
  assert(!json.includes("prescription"));

  await savedService.addItem(userId, lists[0].id, { listingId });
  const payload = await savedService.listItems(userId, lists[0].id);
  const itemsJson = JSON.stringify(payload);
  assert(!itemsJson.includes("seller_tenant"));
  assert(payload.items.length >= 1);

  await cleanupUser(userId);
});

savedTest("customer can remove saved listing", async () => {
  const { userId } = await createBuyer();
  const listingId = await seedPublicListing();
  await savedService.saveListing(userId, listingId);
  const removed = await savedService.unsaveListing(userId, listingId);
  assertEquals(removed.removed, true);
  const state = await savedService.getListingSaveState(userId, listingId);
  assertEquals(state.saved, false);

  await cleanupUser(userId);
});
