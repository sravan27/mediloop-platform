#!/usr/bin/env -S deno run -A

/**
 * Idempotent seed: platform visibility boost templates (pharmacy, supplier, marketplace).
 *
 * Does NOT seed aggressive doctor paid ranking templates.
 *
 * Run: deno task seed-visibility-boosts
 */

import { load } from "@std/dotenv";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.208.0/path/mod.ts";
import { postgresService } from "../shared/services/postgresService.ts";
import { visibilityCampaignRepository } from "../modules/visibility/repositories/visibilityCampaignRepository.ts";
import type {
  CreateVisibilityCampaignInput,
  VisibilityCampaignLabel,
  VisibilityCampaignType,
  VisibilityTargetEntityType,
} from "../modules/visibility/types/visibilityCampaign.ts";

const scriptDir = dirname(fromFileUrl(import.meta.url));
const backendDir = join(scriptDir, "..");
await load({ envPath: join(backendDir, ".env.development"), export: false }).catch(() => undefined);

interface BoostTemplateSeed {
  templateKey: string;
  name: string;
  description: string;
  campaignType: VisibilityCampaignType;
  targetEntityType: VisibilityTargetEntityType;
  label: VisibilityCampaignLabel;
  purpose: string;
}

const PLATFORM_TEMPLATES: BoostTemplateSeed[] = [
  {
    templateKey: "featured_pharmacy_profile",
    name: "Featured pharmacy profile",
    description: "Highlighted local pharmacy profile in public discovery.",
    campaignType: "featured_profile",
    targetEntityType: "pharmacy",
    label: "featured",
    purpose: "featured_pharmacy_profile",
  },
  {
    templateKey: "express_delivery_highlight",
    name: "Express delivery highlight",
    description: "Highlight pharmacies offering express delivery under 4 hours.",
    campaignType: "express_delivery_highlight",
    targetEntityType: "pharmacy",
    label: "featured",
    purpose: "express_delivery_highlight",
  },
  {
    templateKey: "extended_hours_highlight",
    name: "Extended hours highlight",
    description: "Nights, weekends, and holiday availability.",
    campaignType: "service_highlight",
    targetEntityType: "pharmacy",
    label: "featured",
    purpose: "extended_hours_highlight",
  },
  {
    templateKey: "pharmacy_service_highlight",
    name: "Pharmacy service highlight",
    description: "Vaccination, rapid tests, telepharmacy, chronic follow-up.",
    campaignType: "service_highlight",
    targetEntityType: "pharmacy_service",
    label: "featured",
    purpose: "pharmacy_service_highlight",
  },
  {
    templateKey: "marketplace_featured_seller",
    name: "Marketplace featured seller",
    description: "Promote pharmacies selling eligible public marketplace products.",
    campaignType: "marketplace_featured_seller",
    targetEntityType: "pharmacy",
    label: "sponsored",
    purpose: "marketplace_featured_seller",
  },
  {
    templateKey: "featured_supplier",
    name: "Featured supplier",
    description: "Visible in pharmacy ordering portal and supplier directory.",
    campaignType: "featured_supplier",
    targetEntityType: "supplier",
    label: "featured",
    purpose: "featured_supplier",
  },
  {
    templateKey: "sponsored_supplier_product",
    name: "Sponsored supplier product",
    description: "Sponsored placement inside supplier catalog / pharmacy ordering.",
    campaignType: "sponsored_supplier_product",
    targetEntityType: "supplier_product",
    label: "sponsored",
    purpose: "sponsored_supplier_product",
  },
  {
    templateKey: "seasonal_supplier_campaign",
    name: "Seasonal supplier campaign",
    description: "Allergy season, winter care, travel health, sports/wellness.",
    campaignType: "seasonal_campaign",
    targetEntityType: "supplier",
    label: "sponsored",
    purpose: "seasonal_supplier_campaign",
  },
  {
    templateKey: "category_placement",
    name: "Category placement",
    description: "Preferred placement inside marketplace categories.",
    campaignType: "category_placement",
    targetEntityType: "marketplace_product",
    label: "sponsored",
    purpose: "category_placement",
  },
  {
    templateKey: "sponsored_marketplace_product",
    name: "Sponsored marketplace product",
    description: "Sponsored public marketplace listing (compliance_status = eligible only).",
    campaignType: "sponsored_marketplace_product",
    targetEntityType: "marketplace_product",
    label: "sponsored",
    purpose: "sponsored_marketplace_product",
  },
  {
    templateKey: "featured_marketplace_product",
    name: "Featured marketplace product",
    description: "Featured eligible public marketplace product.",
    campaignType: "featured_marketplace_product",
    targetEntityType: "marketplace_product",
    label: "featured",
    purpose: "featured_marketplace_product",
  },
  {
    templateKey: "category_featured_product",
    name: "Category featured product",
    description: "Category-level featured/sponsored product placement.",
    campaignType: "category_featured_product",
    targetEntityType: "marketplace_product",
    label: "featured",
    purpose: "category_featured_product",
  },
];

async function assertVisibilityTablesReady(): Promise<void> {
  const { rows } = await postgresService.query(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'visibility_campaigns'
     ) AS ready`,
  );
  if (!rows[0]?.ready) {
    throw new Error(
      "visibility_campaigns table missing — apply migration_114_visibility_campaigns.sql first",
    );
  }
}

function templateToInput(t: BoostTemplateSeed): CreateVisibilityCampaignInput {
  const startAt = new Date("2026-01-01T00:00:00.000Z").toISOString();
  const endAt = new Date("2099-12-31T23:59:59.000Z").toISOString();
  return {
    name: t.name,
    description: t.description,
    ownerType: "platform",
    campaignType: t.campaignType,
    targetEntityType: t.targetEntityType,
    startAt,
    endAt,
    status: "draft",
    label: t.label,
    boostWeight: 1.1,
    metadata: {
      template_key: t.templateKey,
      purpose: t.purpose,
      seed_version: 1,
      doctor_paid_ranking: false,
      public_safe_only: t.targetEntityType === "marketplace_product",
    },
  };
}

async function main(): Promise<void> {
  await assertVisibilityTablesReady();
  let created = 0;
  let updated = 0;
  for (const t of PLATFORM_TEMPLATES) {
    const existing = await visibilityCampaignRepository.getByTemplateKey(t.templateKey);
    await visibilityCampaignRepository.upsertPlatformTemplate(
      t.templateKey,
      templateToInput(t),
    );
    if (existing) {
      updated++;
    } else {
      created++;
    }
  }
  console.log(
    `[seed-visibility-boosts] Done: ${PLATFORM_TEMPLATES.length} templates (${created} new, ${updated} updated).`,
  );
  console.log("[seed-visibility-boosts] Doctor aggressive paid ranking templates: NOT seeded (policy).");
}

if (import.meta.main) {
  await main();
}
