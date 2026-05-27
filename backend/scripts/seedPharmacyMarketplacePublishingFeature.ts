#!/usr/bin/env -S deno run -A

/**
 * Idempotent seed: pharmacy marketplace publishing subscription features.
 *
 * - Feature `pharmacy_marketplace_publishing` (boolean gate)
 * - Optional limits on Pharma Max (`pharmacist_pharma_max`)
 * - Marketing bullet on Pharma Max plan
 *
 * Safe to re-run after `seed-subscription-plans-xlsx` (re-attaches plan_features).
 *
 * Run: deno task seed-pharmacy-marketplace-publishing
 */

import { load } from "@std/dotenv";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.208.0/path/mod.ts";
import { postgresService } from "../shared/services/postgresService.ts";
import { FeatureCategory } from "../shared/types/index.ts";

const scriptDir = dirname(fromFileUrl(import.meta.url));
const backendDir = join(scriptDir, "..");
await load({ envPath: join(backendDir, ".env.development"), export: false }).catch(() => undefined);

const PHARMA_MAX_PLAN_KEY = "pharmacist_pharma_max";

const FEATURES: Array<{
  key: string;
  name: string;
  description: string;
  category: FeatureCategory;
  value_type: "boolean" | "integer" | "string";
  default_value: string;
}> = [
  {
    key: "pharmacy_marketplace_publishing",
    name: "Marketplace Publishing",
    description:
      "Publish eligible OTC, wellness, and parapharmacy products to the Mediloop public marketplace.",
    category: FeatureCategory.INTEGRATIONS,
    value_type: "boolean",
    default_value: "false",
  },
  {
    key: "marketplace_listing_limit",
    name: "Marketplace listing limit",
    description: "Maximum concurrently published marketplace listings for the pharmacy.",
    category: FeatureCategory.CAPACITY,
    value_type: "integer",
    default_value: "0",
  },
  {
    key: "marketplace_feature_enabled",
    name: "Marketplace feature enabled",
    description: "Master switch for marketplace publishing capabilities.",
    category: FeatureCategory.INTEGRATIONS,
    value_type: "boolean",
    default_value: "false",
  },
  {
    key: "marketplace_api_access",
    name: "Marketplace API access",
    description: "Future: programmatic marketplace listing feeds.",
    category: FeatureCategory.API_ACCESS,
    value_type: "boolean",
    default_value: "false",
  },
  {
    key: "marketplace_commission_rate",
    name: "Marketplace commission rate",
    description: "Future: commission rate override for marketplace sales.",
    category: FeatureCategory.INTEGRATIONS,
    value_type: "string",
    default_value: "",
  },
];

/** Fails fast when dev DB still has legacy `features` / `plans` without `key`. */
async function assertSubscriptionCatalogReady(): Promise<void> {
  const { rows } = await postgresService.query(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'features'
     ) AS has_features,
     EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'features'
         AND column_name = 'key'
     ) AS has_feature_key,
     EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'plan_features'
     ) AS has_plan_features`,
  );
  const r = rows[0] as {
    has_features: boolean;
    has_feature_key: boolean;
    has_plan_features: boolean;
  };
  if (!r.has_features || !r.has_feature_key || !r.has_plan_features) {
    console.error(
      "\n❌ Subscription catalog schema is missing on this database.\n" +
        "   The `features` table must have a `key` column (migration_015).\n\n" +
        "   Apply on Neon (in order):\n" +
        "     1. migration_015a_rename_legacy_catalog_tables.sql  (only if features has no key)\n" +
        "     2. migration_015_subscription_catalog.sql\n" +
        "     3. migration_016_plan_junctions_repoint.sql         (if plan_features FK errors)\n" +
        "     4. migration_031_plan_marketing_items.sql\n\n" +
        "   Then seed:\n" +
        "     deno task seed-subscription-system\n" +
        "     deno task seed-subscription-plans-xlsx\n" +
        "     deno task seed-pharmacy-marketplace-publishing\n\n" +
        "   See docs/operations/subscription-catalog-runbook.md\n",
    );
    await postgresService.close();
    Deno.exit(1);
  }
}

async function upsertFeature(
  f: (typeof FEATURES)[number],
): Promise<string> {
  const { rows } = await postgresService.query(
    `INSERT INTO features (name, key, category, description, default_value, value_type)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (key) DO UPDATE SET
       name = EXCLUDED.name,
       description = EXCLUDED.description,
       category = EXCLUDED.category,
       default_value = EXCLUDED.default_value,
       value_type = EXCLUDED.value_type,
       updated_at = now()
     RETURNING id::text`,
    [f.name, f.key, f.category, f.description, f.default_value, f.value_type],
  );
  return String(rows[0].id);
}

async function attachPlanFeature(
  planId: string,
  featureId: string,
  value: string,
): Promise<void> {
  await postgresService.query(
    `INSERT INTO plan_features (plan_id, feature_id, value)
     VALUES ($1, $2, $3)
     ON CONFLICT (plan_id, feature_id) DO UPDATE SET value = EXCLUDED.value`,
    [planId, featureId, value],
  );
}

async function upsertMarketingBullet(planId: string, text: string): Promise<void> {
  await postgresService.query(
    `INSERT INTO plan_marketing_items (plan_id, kind, label, sort_order)
     SELECT $1, 'bullet', $2, 90
     WHERE NOT EXISTS (
       SELECT 1 FROM plan_marketing_items
       WHERE plan_id = $1 AND kind = 'bullet' AND label = $2
     )`,
    [planId, text],
  );
}

async function main(): Promise<void> {
  await assertSubscriptionCatalogReady();

  const featureIds: Record<string, string> = {};
  for (const f of FEATURES) {
    featureIds[f.key] = await upsertFeature(f);
    console.log(`✓ feature ${f.key}`);
  }

  const planRes = await postgresService.query(
    `SELECT id::text FROM plans WHERE key = $1 LIMIT 1`,
    [PHARMA_MAX_PLAN_KEY],
  );
  if (planRes.rows.length === 0) {
    console.warn(
      `⚠ Plan ${PHARMA_MAX_PLAN_KEY} not found — run seed-subscription-plans-xlsx first, then re-run this script.`,
    );
    await postgresService.close();
    Deno.exit(0);
  }
  const planId = String(planRes.rows[0].id);

  await attachPlanFeature(planId, featureIds.pharmacy_marketplace_publishing, "true");
  await attachPlanFeature(planId, featureIds.marketplace_feature_enabled, "true");
  await attachPlanFeature(planId, featureIds.marketplace_listing_limit, "500");
  await attachPlanFeature(planId, featureIds.marketplace_api_access, "false");
  await attachPlanFeature(planId, featureIds.marketplace_commission_rate, "");
  console.log(`✓ attached marketplace features to ${PHARMA_MAX_PLAN_KEY}`);

  await upsertMarketingBullet(
    planId,
    "Sell eligible parapharmacy products on the Mediloop marketplace.",
  );
  console.log("✓ marketing bullet on Pharma Max");

  console.log(
    "\nNote: Pharma Stock may receive marketplace publishing later via plan_features — not enabled by default.",
  );
  await postgresService.close();
}

main().catch((err) => {
  console.error(err);
  Deno.exit(1);
});
