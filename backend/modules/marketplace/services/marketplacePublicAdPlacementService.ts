/**
 * PR-21 — Public marketplace ad placements + impression/click telemetry.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { resolvePublicListingById } from "./marketplacePublicListingResolver.ts";
import type {
  AdCampaignType,
  AdPlacement,
  PublicAdPlacementItem,
  SponsoredLabel,
} from "../types/adCampaign.ts";

const PLACEMENTS = new Set<AdPlacement>([
  "homepage",
  "category",
  "search",
  "product_recommendation_slot",
]);

const TYPE_TO_PLACEMENTS: Record<AdCampaignType, AdPlacement[]> = {
  homepage_banner: ["homepage"],
  featured_category: ["category"],
  search_boost: ["search"],
  featured_product: ["search", "product_recommendation_slot", "homepage"],
};

const TYPE_TO_LABEL: Record<AdCampaignType, SponsoredLabel> = {
  homepage_banner: "Promoted",
  featured_category: "Promoted",
  search_boost: "Sponsored",
  featured_product: "Sponsored",
};

export class MarketplacePublicAdError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = "MarketplacePublicAdError";
  }
}

async function expireDueCampaigns(): Promise<void> {
  await postgresService.query(
    `UPDATE marketplace.ad_campaigns
     SET status = 'expired', updated_at = now()
     WHERE status IN ('active', 'paused') AND end_at < now()`,
  );
}

function parsePlacement(raw: string | null): AdPlacement {
  const value = String(raw ?? "search").trim() as AdPlacement;
  if (!PLACEMENTS.has(value)) {
    throw new MarketplacePublicAdError(
      "placement must be homepage, category, search, or product_recommendation_slot.",
      "INVALID_PLACEMENT",
    );
  }
  return value;
}

function formatPrice(cents: number | null): string | null {
  if (cents == null) return null;
  return `€${(cents / 100).toFixed(2)}`;
}

export class MarketplacePublicAdPlacementService {
  async listPlacements(opts: {
    placement?: string | null;
    category?: string | null;
    limit?: number;
  }): Promise<{ items: PublicAdPlacementItem[] }> {
    await expireDueCampaigns();
    const placement = parsePlacement(opts.placement ?? "search");
    const limit = Math.min(Math.max(1, Math.floor(opts.limit ?? 12)), 50);

    const r = await postgresService.query(
      `SELECT c.id::text AS campaign_id, c.campaign_type, p.listing_id::text
       FROM marketplace.ad_campaigns c
       JOIN marketplace.ad_campaign_products p ON p.campaign_id = c.id
       WHERE c.status = 'active'
         AND c.start_at <= now()
         AND c.end_at > now()
       ORDER BY c.updated_at DESC
       LIMIT $1`,
      [limit * 5],
    );

    const items: PublicAdPlacementItem[] = [];
    for (const row of r.rows) {
      const campaignId = String((row as Record<string, unknown>).campaign_id);
      const campaignType = String(
        (row as Record<string, unknown>).campaign_type,
      ) as AdCampaignType;
      const listingId = String((row as Record<string, unknown>).listing_id);

      const allowed = TYPE_TO_PLACEMENTS[campaignType] ?? [];
      if (!allowed.includes(placement)) continue;

      const snapshot = await resolvePublicListingById(listingId);
      if (!snapshot) continue;

      if (opts.category) {
        const cat = snapshot.metadata.categoryLabel?.toLowerCase() ?? "";
        if (!cat.includes(opts.category.toLowerCase())) continue;
      }

      items.push({
        campaignId,
        listingId,
        campaignType,
        sponsoredLabel: TYPE_TO_LABEL[campaignType],
        placement,
        displayName: snapshot.metadata.publicTitle,
        imageUrl: snapshot.metadata.imageUrl,
        categoryLabel: snapshot.metadata.categoryLabel,
        priceLabel: formatPrice(snapshot.unitPriceAmount),
      });

      if (items.length >= limit) break;
    }

    return { items };
  }

  async recordImpression(body: Record<string, unknown>): Promise<{ recorded: true }> {
    const campaignId = String(body.campaignId ?? "").trim();
    const listingId = String(body.listingId ?? "").trim();
    const placement = parsePlacement(String(body.placement ?? "search"));

    if (!campaignId || !listingId) {
      throw new MarketplacePublicAdError("campaignId and listingId are required.", "INVALID_BODY");
    }

    await postgresService.query(
      `INSERT INTO marketplace.ad_impressions (campaign_id, listing_id, placement)
       SELECT c.id, $2::uuid, $3
       FROM marketplace.ad_campaigns c
       WHERE c.id = $1::uuid AND c.status = 'active'
       LIMIT 1`,
      [campaignId, listingId, placement],
    );

    return { recorded: true };
  }

  async recordClick(body: Record<string, unknown>): Promise<{ recorded: true }> {
    const campaignId = String(body.campaignId ?? "").trim();
    const listingId = String(body.listingId ?? "").trim();

    if (!campaignId || !listingId) {
      throw new MarketplacePublicAdError("campaignId and listingId are required.", "INVALID_BODY");
    }

    await postgresService.query(
      `INSERT INTO marketplace.ad_clicks (campaign_id, listing_id)
       SELECT c.id, $2::uuid
       FROM marketplace.ad_campaigns c
       WHERE c.id = $1::uuid AND c.status = 'active'
       LIMIT 1`,
      [campaignId, listingId],
    );

    return { recorded: true };
  }
}

let singleton: MarketplacePublicAdPlacementService | null = null;

export function marketplacePublicAdPlacementService(): MarketplacePublicAdPlacementService {
  if (!singleton) singleton = new MarketplacePublicAdPlacementService();
  return singleton;
}

export function _resetMarketplacePublicAdPlacementServiceForTests(): void {
  singleton = null;
}
