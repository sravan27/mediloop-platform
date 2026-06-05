/**
 * PR-21 — Supplier marketplace ad campaigns (flat monthly v1).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { isSupplierMembershipRole } from "../../supplier/authorization/supplierCapabilities.ts";
import type { MarketplaceSellerActor } from "../types/sellerFulfilment.ts";
import {
  resolvePublicListingById,
} from "./marketplacePublicListingResolver.ts";
import {
  flatMonthlyFeeForType,
} from "./marketplaceAdCampaignPricing.ts";
import type {
  AdCampaignAnalyticsSummary,
  AdCampaignResponse,
  AdCampaignStatus,
  AdCampaignType,
} from "../types/adCampaign.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CAMPAIGN_TYPES = new Set<AdCampaignType>([
  "featured_product",
  "featured_category",
  "search_boost",
  "homepage_banner",
]);

export class MarketplaceAdCampaignError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "MarketplaceAdCampaignError";
  }
}

type CampaignRow = {
  id: string;
  seller_tenant_id: string;
  name: string;
  campaign_type: AdCampaignType;
  status: AdCampaignStatus;
  start_at: string;
  end_at: string;
  daily_budget_amount: number | null;
  total_budget_amount: number | null;
  bid_amount: number | null;
  currency: string;
  created_at: string;
  updated_at: string;
};

function parseUuid(id: string, field: string): string {
  const trimmed = id.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new MarketplaceAdCampaignError(`${field} must be a UUID.`, "invalid_id");
  }
  return trimmed;
}

function parseCampaignType(raw: unknown): AdCampaignType {
  const value = String(raw ?? "").trim() as AdCampaignType;
  if (!CAMPAIGN_TYPES.has(value)) {
    throw new MarketplaceAdCampaignError(
      "campaignType must be featured_product, featured_category, search_boost, or homepage_banner.",
      "INVALID_CAMPAIGN_TYPE",
    );
  }
  return value;
}

function parseIsoDate(raw: unknown, field: string): Date {
  const d = new Date(String(raw ?? ""));
  if (Number.isNaN(d.getTime())) {
    throw new MarketplaceAdCampaignError(`${field} must be a valid ISO date.`, "invalid_date");
  }
  return d;
}

function assertSupplierActor(actor: MarketplaceSellerActor): void {
  if (actor.tenantType !== "supplier") {
    throw new MarketplaceAdCampaignError(
      "Supplier workspace required for marketplace advertising.",
      "SUPPLIER_WORKSPACE_REQUIRED",
    );
  }
  if (!isSupplierMembershipRole(actor.role)) {
    throw new MarketplaceAdCampaignError(
      "Insufficient supplier permissions.",
      "FORBIDDEN",
    );
  }
}

async function expireDueCampaigns(): Promise<void> {
  await postgresService.query(
    `UPDATE marketplace.ad_campaigns
     SET status = 'expired', updated_at = now()
     WHERE status IN ('active', 'paused') AND end_at < now()`,
  );
}

async function loadCampaignRow(campaignId: string): Promise<CampaignRow | null> {
  const r = await postgresService.query(
    `SELECT id::text, seller_tenant_id::text, name, campaign_type, status,
            start_at::text, end_at::text, daily_budget_amount, total_budget_amount,
            bid_amount, currency, created_at::text, updated_at::text
     FROM marketplace.ad_campaigns
     WHERE id = $1::uuid
     LIMIT 1`,
    [campaignId],
  );
  if (!r.rows.length) return null;
  return r.rows[0] as CampaignRow;
}

async function loadCampaignProducts(campaignId: string) {
  const r = await postgresService.query(
    `SELECT id::text, listing_id::text
     FROM marketplace.ad_campaign_products
     WHERE campaign_id = $1::uuid
     ORDER BY created_at ASC`,
    [campaignId],
  );
  return r.rows.map((row) => ({
    id: String((row as Record<string, unknown>).id),
    listingId: String((row as Record<string, unknown>).listing_id),
  }));
}

async function assertListingsOwnedBySeller(
  sellerTenantId: string,
  listingIds: string[],
): Promise<void> {
  for (const listingId of listingIds) {
    const snapshot = await resolvePublicListingById(listingId);
    if (!snapshot) {
      throw new MarketplaceAdCampaignError(
        "Listing is not eligible for marketplace advertising.",
        "LISTING_NOT_AD_ELIGIBLE",
        { listingId },
      );
    }
    if (snapshot.sellerTenantId !== sellerTenantId) {
      throw new MarketplaceAdCampaignError(
        "Listing does not belong to this supplier.",
        "LISTING_NOT_OWNED",
        { listingId },
      );
    }
  }
}

async function enrichProducts(
  products: Array<{ id: string; listingId: string }>,
) {
  const enriched = [];
  for (const product of products) {
    const snapshot = await resolvePublicListingById(product.listingId);
    enriched.push({
      id: product.id,
      listingId: product.listingId,
      displayName: snapshot?.metadata.publicTitle ?? "Marketplace listing",
      imageUrl: snapshot?.metadata.imageUrl ?? null,
      categoryLabel: snapshot?.metadata.categoryLabel ?? null,
    });
  }
  return enriched;
}

async function metricsForCampaign(campaignId: string) {
  const impressions = await postgresService.query(
    `SELECT COUNT(*)::text AS count FROM marketplace.ad_impressions
     WHERE campaign_id = $1::uuid`,
    [campaignId],
  );
  const clicks = await postgresService.query(
    `SELECT COUNT(*)::text AS count FROM marketplace.ad_clicks
     WHERE campaign_id = $1::uuid`,
    [campaignId],
  );
  const imp = Number((impressions.rows[0] as Record<string, unknown> | undefined)?.count ?? 0);
  const clk = Number((clicks.rows[0] as Record<string, unknown> | undefined)?.count ?? 0);
  return {
    impressions: imp,
    clicks: clk,
    ctr: imp > 0 ? clk / imp : null,
  };
}

function toResponse(
  row: CampaignRow,
  products: Awaited<ReturnType<typeof enrichProducts>>,
  metrics?: { impressions: number; clicks: number; ctr: number | null },
): AdCampaignResponse {
  return {
    id: row.id,
    sellerTenantId: row.seller_tenant_id,
    name: row.name,
    campaignType: row.campaign_type,
    status: row.status,
    startAt: row.start_at,
    endAt: row.end_at,
    dailyBudgetAmount: row.daily_budget_amount,
    totalBudgetAmount: row.total_budget_amount,
    bidAmount: row.bid_amount,
    currency: row.currency,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    products,
    ...(metrics ?? {}),
  };
}

export class MarketplaceAdCampaignService {
  async listCampaigns(actor: MarketplaceSellerActor): Promise<{ campaigns: AdCampaignResponse[] }> {
    assertSupplierActor(actor);
    await expireDueCampaigns();

    const r = await postgresService.query(
      `SELECT id::text FROM marketplace.ad_campaigns
       WHERE seller_tenant_id = $1::uuid
       ORDER BY created_at DESC`,
      [actor.tenantId],
    );

    const campaigns: AdCampaignResponse[] = [];
    for (const row of r.rows) {
      const id = String((row as Record<string, unknown>).id);
      const campaign = await this.getCampaign(actor, id, { includeMetrics: true });
      campaigns.push(campaign);
    }
    return { campaigns };
  }

  async getCampaign(
    actor: MarketplaceSellerActor,
    campaignId: string,
    opts: { includeMetrics?: boolean } = {},
  ): Promise<AdCampaignResponse> {
    assertSupplierActor(actor);
    await expireDueCampaigns();
    const id = parseUuid(campaignId, "campaignId");
    const row = await loadCampaignRow(id);
    if (!row || row.seller_tenant_id !== actor.tenantId) {
      throw new MarketplaceAdCampaignError("Campaign not found.", "CAMPAIGN_NOT_FOUND");
    }
    const products = await enrichProducts(await loadCampaignProducts(id));
    const metrics = opts.includeMetrics ? await metricsForCampaign(id) : undefined;
    return toResponse(row, products, metrics);
  }

  async createCampaign(
    actor: MarketplaceSellerActor,
    body: Record<string, unknown>,
  ): Promise<AdCampaignResponse> {
    assertSupplierActor(actor);

    const name = String(body.name ?? "").trim();
    if (!name) {
      throw new MarketplaceAdCampaignError("Campaign name is required.", "NAME_REQUIRED");
    }

    const campaignType = parseCampaignType(body.campaignType ?? body.campaign_type);
    const startAt = parseIsoDate(body.startAt ?? body.start_at, "startAt");
    const endAt = parseIsoDate(body.endAt ?? body.end_at, "endAt");
    if (endAt <= startAt) {
      throw new MarketplaceAdCampaignError("endAt must be after startAt.", "invalid_date_range");
    }

    const listingIds = Array.isArray(body.listingIds)
      ? body.listingIds.map((id) => parseUuid(String(id), "listingId"))
      : Array.isArray(body.products)
      ? (body.products as unknown[]).map((p) =>
        parseUuid(String((p as Record<string, unknown>).listingId ?? ""), "listingId")
      )
      : [];

    if (listingIds.length === 0) {
      throw new MarketplaceAdCampaignError(
        "At least one listing is required.",
        "LISTINGS_REQUIRED",
      );
    }

    await assertListingsOwnedBySeller(actor.tenantId, listingIds);

    const monthlyFee = flatMonthlyFeeForType(campaignType);
    const status: AdCampaignStatus = body.status === "active" ? "active" : "draft";
    if (status === "active" && startAt > new Date()) {
      throw new MarketplaceAdCampaignError(
        "Cannot activate before startAt.",
        "INVALID_STATUS",
      );
    }

    const inserted = await postgresService.query(
      `INSERT INTO marketplace.ad_campaigns (
         seller_tenant_id, name, campaign_type, status, start_at, end_at,
         total_budget_amount, currency
       ) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, 'EUR')
       RETURNING id::text`,
      [
        actor.tenantId,
        name,
        campaignType,
        status,
        startAt.toISOString(),
        endAt.toISOString(),
        monthlyFee,
      ],
    );
    const campaignId = String((inserted.rows[0] as Record<string, unknown>).id);

    for (const listingId of listingIds) {
      await postgresService.query(
        `INSERT INTO marketplace.ad_campaign_products (campaign_id, listing_id)
         VALUES ($1::uuid, $2::uuid)`,
        [campaignId, listingId],
      );
    }

    return this.getCampaign(actor, campaignId, { includeMetrics: true });
  }

  async updateCampaign(
    actor: MarketplaceSellerActor,
    campaignId: string,
    body: Record<string, unknown>,
  ): Promise<AdCampaignResponse> {
    assertSupplierActor(actor);
    const id = parseUuid(campaignId, "campaignId");
    const row = await loadCampaignRow(id);
    if (!row || row.seller_tenant_id !== actor.tenantId) {
      throw new MarketplaceAdCampaignError("Campaign not found.", "CAMPAIGN_NOT_FOUND");
    }
    if (row.status === "expired" || row.status === "completed") {
      throw new MarketplaceAdCampaignError(
        "Completed or expired campaigns cannot be updated.",
        "CAMPAIGN_NOT_EDITABLE",
      );
    }

    const name = body.name != null ? String(body.name).trim() : row.name;
    if (!name) {
      throw new MarketplaceAdCampaignError("Campaign name is required.", "NAME_REQUIRED");
    }

    let status: AdCampaignStatus = row.status;
    if (body.status != null) {
      const next = String(body.status).trim() as AdCampaignStatus;
      if (!["draft", "active", "paused", "completed"].includes(next)) {
        throw new MarketplaceAdCampaignError("Invalid campaign status.", "INVALID_STATUS");
      }
      status = next;
    }

    const startAt = body.startAt != null || body.start_at != null
      ? parseIsoDate(body.startAt ?? body.start_at, "startAt")
      : new Date(row.start_at);
    const endAt = body.endAt != null || body.end_at != null
      ? parseIsoDate(body.endAt ?? body.end_at, "endAt")
      : new Date(row.end_at);

    if (endAt <= startAt) {
      throw new MarketplaceAdCampaignError("endAt must be after startAt.", "invalid_date_range");
    }

    await postgresService.query(
      `UPDATE marketplace.ad_campaigns
       SET name = $2, status = $3, start_at = $4, end_at = $5, updated_at = now()
       WHERE id = $1::uuid`,
      [id, name, status, startAt.toISOString(), endAt.toISOString()],
    );

    if (Array.isArray(body.listingIds)) {
      const listingIds = body.listingIds.map((lid) => parseUuid(String(lid), "listingId"));
      await assertListingsOwnedBySeller(actor.tenantId, listingIds);
      await postgresService.query(
        `DELETE FROM marketplace.ad_campaign_products WHERE campaign_id = $1::uuid`,
        [id],
      );
      for (const listingId of listingIds) {
        await postgresService.query(
          `INSERT INTO marketplace.ad_campaign_products (campaign_id, listing_id)
           VALUES ($1::uuid, $2::uuid)`,
          [id, listingId],
        );
      }
    }

    return this.getCampaign(actor, id, { includeMetrics: true });
  }

  async deleteCampaign(
    actor: MarketplaceSellerActor,
    campaignId: string,
  ): Promise<{ deleted: true }> {
    assertSupplierActor(actor);
    const id = parseUuid(campaignId, "campaignId");
    const row = await loadCampaignRow(id);
    if (!row || row.seller_tenant_id !== actor.tenantId) {
      throw new MarketplaceAdCampaignError("Campaign not found.", "CAMPAIGN_NOT_FOUND");
    }
    if (row.status === "active") {
      throw new MarketplaceAdCampaignError(
        "Pause or complete active campaigns before deleting.",
        "CAMPAIGN_ACTIVE",
      );
    }

    await postgresService.query(
      `DELETE FROM marketplace.ad_campaigns WHERE id = $1::uuid`,
      [id],
    );
    return { deleted: true };
  }

  async getAnalyticsSummary(
    actor: MarketplaceSellerActor,
  ): Promise<AdCampaignAnalyticsSummary> {
    assertSupplierActor(actor);
    await expireDueCampaigns();

    const campaigns = await this.listCampaigns(actor);
    let totalImpressions = 0;
    let totalClicks = 0;
    let activeCampaigns = 0;

    const rows = campaigns.campaigns.map((c) => {
      const impressions = c.impressions ?? 0;
      const clicks = c.clicks ?? 0;
      totalImpressions += impressions;
      totalClicks += clicks;
      if (c.status === "active") activeCampaigns += 1;
      return {
        id: c.id,
        name: c.name,
        status: c.status,
        impressions,
        clicks,
        ctr: c.ctr ?? null,
      };
    });

    return {
      activeCampaigns,
      totalImpressions,
      totalClicks,
      ctr: totalImpressions > 0 ? totalClicks / totalImpressions : null,
      campaigns: rows,
    };
  }
}

let singleton: MarketplaceAdCampaignService | null = null;

export function marketplaceAdCampaignService(): MarketplaceAdCampaignService {
  if (!singleton) singleton = new MarketplaceAdCampaignService();
  return singleton;
}

export function _resetMarketplaceAdCampaignServiceForTests(): void {
  singleton = null;
}
