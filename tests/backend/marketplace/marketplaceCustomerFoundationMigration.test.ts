/**
 * PR-1 — marketplace schema + customer_profiles + consent_preferences
 *
 * Static checks run without a database.
 * Integration test requires TEST_DATABASE_URL; applies migration_135 when missing.
 *
 * Run:
 *   deno test --config backend/deno.json --allow-read --allow-env --allow-net tests/backend/marketplace/marketplaceCustomerFoundationMigration.test.ts
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { TestDb } from "../../utils/testDb.ts";

const REPO_ROOT = join(
  dirname(fromFileUrl(import.meta.url)),
  "../../..",
);
const MIGRATION_FILE = join(
  REPO_ROOT,
  "backend/migrations/migration_135_marketplace_customer_foundation.sql",
);
const BCRYPT_PLACEHOLDER =
  "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

Deno.test("migration_135 — SQL defines marketplace customer foundation", async () => {
  const sql = await Deno.readTextFile(MIGRATION_FILE);
  assert(sql.includes("CREATE SCHEMA IF NOT EXISTS marketplace"));
  assert(sql.includes("marketplace.customer_profiles"));
  assert(sql.includes("marketplace.consent_preferences"));
  assert(sql.includes("REFERENCES auth.users(id) ON DELETE CASCADE"));
  assert(sql.includes("profile_origin"));
  assert(sql.includes("marketing_emails BOOLEAN NOT NULL DEFAULT false"));
});

Deno.test({
  name: "migration_135 — integration (apply, schema, FK cascade)",
  ignore: !hasDatabaseUrl,
  sanitizeResources: false,
  sanitizeOps: false,
}, async (t) => {
  const testDb = new TestDb();

  await t.step("connect", async () => {
    await testDb.connect();
  });

  await t.step("apply migration when missing", async () => {
    const ready = await testDb.query<{ ready: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'marketplace' AND table_name = 'customer_profiles'
       ) AS ready`,
    );
    if (ready[0]?.ready) return;

    const sql = await Deno.readTextFile(MIGRATION_FILE);
    await testDb.query(sql);
  });

  await t.step("schema objects exist", async () => {
    const rows = await testDb.query<{ key: string; exists: boolean }>(
      `SELECT 'schema.marketplace' AS key, EXISTS (
         SELECT 1 FROM information_schema.schemata WHERE schema_name = 'marketplace'
       ) AS exists
       UNION ALL
       SELECT 'table.customer_profiles', EXISTS (
         SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'marketplace' AND table_name = 'customer_profiles'
       )
       UNION ALL
       SELECT 'table.consent_preferences', EXISTS (
         SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'marketplace' AND table_name = 'consent_preferences'
       )`,
    );
    for (const r of rows) {
      assertEquals(r.exists, true, `Expected: ${r.key}`);
    }
  });

  await t.step("customer_profiles + consent_preferences FK round-trip", async () => {
    const email = `mkt-foundation-${Date.now()}@example.com`;
    const users = await testDb.query<{ id: string }>(
      `INSERT INTO auth.users (
         email, password_hash, full_name, role, role_id, is_active, email_verified
       )
       SELECT $1, $2, 'Marketplace Foundation Test', 'patient', r.id, true, true
       FROM public.roles r
       WHERE r.name = 'patient'
       LIMIT 1
       RETURNING id::text AS id`,
      [email, BCRYPT_PLACEHOLDER],
    );
    const userId = users[0].id;

    try {
      await testDb.execute(
        `INSERT INTO marketplace.customer_profiles (user_id, profile_origin, display_name)
         VALUES ($1::uuid, 'unknown', 'Test Shopper')`,
        [userId],
      );
      await testDb.execute(
        `INSERT INTO marketplace.consent_preferences (user_id) VALUES ($1::uuid)`,
        [userId],
      );

      const consent = await testDb.query<{ marketing_emails: boolean }>(
        `SELECT marketing_emails FROM marketplace.consent_preferences WHERE user_id = $1::uuid`,
        [userId],
      );
      assertEquals(consent[0]?.marketing_emails, false);

      let duplicateRejected = false;
      try {
        await testDb.execute(
          `INSERT INTO marketplace.customer_profiles (user_id) VALUES ($1::uuid)`,
          [userId],
        );
      } catch {
        duplicateRejected = true;
      }
      assert(duplicateRejected, "Duplicate user_id on customer_profiles should fail");

      await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);

      const leftover = await testDb.query<{ n: number }>(
        `SELECT COUNT(*)::int AS n FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
        [userId],
      );
      assertEquals(leftover[0]?.n, 0, "ON DELETE CASCADE should remove customer_profiles");
    } catch (e) {
      await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]).catch(
        () => {},
      );
      throw e;
    }
  });

  await t.step("disconnect", async () => {
    await testDb.close();
  });
});
