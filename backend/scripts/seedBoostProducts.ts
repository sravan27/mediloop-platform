#!/usr/bin/env -S deno run -A

/**
 * Idempotent seed: boost product pricing catalog (Phase 1).
 *
 * Requires: migration_115_boost_products.sql and seed-visibility-boosts templates.
 *
 * Run: deno task seed-boost-products
 */

import { load } from "@std/dotenv";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.208.0/path/mod.ts";
import { postgresService } from "../shared/services/postgresService.ts";
import { PHASE1_BOOST_PRODUCTS } from "../modules/visibility/catalog/boostProductCatalog.ts";
import { boostProductRepository } from "../modules/visibility/repositories/boostProductRepository.ts";
import { visibilityCampaignRepository } from "../modules/visibility/repositories/visibilityCampaignRepository.ts";
import {
  assertBoostProductTemplateMapping,
  visibilityTemplateKeyForBoostProduct,
} from "../modules/visibility/services/boostProductCampaignMapping.ts";

const scriptDir = dirname(fromFileUrl(import.meta.url));
const backendDir = join(scriptDir, "..");
await load({ envPath: join(backendDir, ".env.development"), export: false }).catch(() => undefined);

async function assertTablesReady(): Promise<void> {
  const { rows } = await postgresService.query(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'boost_products'
     ) AS ready`,
  );
  if (!rows[0]?.ready) {
    throw new Error("boost_products table missing — apply migration_115_boost_products.sql first");
  }
}

async function main(): Promise<void> {
  await assertTablesReady();
  let created = 0;
  let updated = 0;
  for (const def of PHASE1_BOOST_PRODUCTS) {
    assertBoostProductTemplateMapping(def.key, def.visibilityTemplateKey);
    const templateKey = visibilityTemplateKeyForBoostProduct(def.key);
    if (templateKey) {
      const template = await visibilityCampaignRepository.getByTemplateKey(templateKey);
      if (!template) {
        console.warn(
          `[seed-boost-products] Warning: visibility template "${templateKey}" not found — run seed-visibility-boosts first`,
        );
      }
    }
    const existing = await boostProductRepository.getByKey(def.key);
    await boostProductRepository.upsertSeed(def);
    if (existing) updated++;
    else created++;
  }
  console.log(
    `[seed-boost-products] Done: ${PHASE1_BOOST_PRODUCTS.length} products (${created} new, ${updated} updated).`,
  );
  console.log("[seed-boost-products] Doctor paid ranking products: NOT seeded (policy).");
}

if (import.meta.main) {
  await main();
}
