/**
 * Pharmacy marketplace products — sellable listings sourced from stock.
 *
 *   GET  /api/pharmacy/marketplace-products
 *   GET  /api/pharmacy/marketplace-products/:stockItemId
 *   PUT  /api/pharmacy/marketplace-products/:stockItemId
 */

import { requirePharmacyCapability } from "../authorization/pharmacyAuthorization.ts";
import {
  assertMarketplaceRegulationTypeAllowed,
  defaultMarketplaceRegulationType,
  parseMarketplaceRegulationType,
} from "../compliance/pharmacyMarketplaceCompliance.ts";
import {
  PharmacyMarketplaceListingRepository,
  type MarketplaceProductSortKey,
  type PharmacyMarketplaceProductFilters,
} from "../repositories/pharmacyMarketplaceListingRepository.ts";
import {
  findMarketplaceSubcategoryDef,
  type MarketplaceCatalogSegment,
  type MarketplaceListingSubcategory,
} from "../catalog/marketplaceProductCategoryTree.ts";
import type { PharmacyMarketplaceFacets } from "../types/pharmacyMarketplaceFacets.ts";
import type {
  PharmacyMarketplaceProductListItem,
  UpsertPharmacyMarketplaceListingBody,
} from "../types/pharmacyMarketplaceProduct.ts";
import type { ProductRegulationType } from "../../supplier/types/b2bSupplierProduct.ts";
import {
  canPublishStockItemToMarketplace,
  type MarketplacePublishGuardResult,
} from "../compliance/pharmacyMarketplacePublishGuard.ts";
import { PrescriptionServiceError } from "./errors.ts";
import { PharmacyMarketplaceEntitlementService } from "./pharmacyMarketplaceEntitlementService.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DEFAULT_LIST_LIMIT = 100;
const MAX_LIST_LIMIT = 200;

export interface ListPharmacyMarketplaceProductsQuery {
  search?: string | null;
  catalogSegment?: string | null;
  listingSubcategory?: string | null;
  visible?: string | null;
  hidden?: string | null;
  regulatoryType?: string | null;
  lowStock?: string | null;
  sortBy?: string | null;
  sortDir?: string | null;
  limit?: number | string | null;
  offset?: number | string | null;
}

export class PharmacyMarketplaceProductService {
  constructor(
    private readonly repo: PharmacyMarketplaceListingRepository =
      new PharmacyMarketplaceListingRepository(),
    private readonly entitlementService = new PharmacyMarketplaceEntitlementService(),
    private readonly publishGuard: (
      stockItemId: string,
      pharmacyTenantId?: string,
    ) => Promise<MarketplacePublishGuardResult> = canPublishStockItemToMarketplace,
  ) {}

  async list(
    actor: PrescriptionActor,
    query: ListPharmacyMarketplaceProductsQuery = {},
  ): Promise<{ items: PharmacyMarketplaceProductListItem[]; total: number }> {
    requirePharmacyCapability(actor, "pharmacy.marketplace.read");
    const filters = parseListQuery(query);
    const [items, total] = await Promise.all([
      this.repo.listEligibleProducts(actor.tenantId, filters),
      this.repo.countEligibleProducts(actor.tenantId, filters),
    ]);
    return { items, total };
  }

  async getFacets(
    actor: PrescriptionActor,
    query: ListPharmacyMarketplaceProductsQuery = {},
  ): Promise<PharmacyMarketplaceFacets> {
    requirePharmacyCapability(actor, "pharmacy.marketplace.read");
    const filters = parseFacetQuery(query);
    return await this.repo.countFacets(actor.tenantId, filters);
  }

  /** Create or refresh a draft listing from inventory (publish flow entry). */
  async publishFromStock(
    actor: PrescriptionActor,
    stockItemId: string,
  ): Promise<PharmacyMarketplaceProductListItem> {
    await this.entitlementService.assertPublishingEnabled(actor.tenantId);
    const id = parseStockItemId(stockItemId);
    const stock = await this.repo.findEligibleStockRow(id, actor.tenantId);
    if (!stock) {
      throw PrescriptionServiceError.notFound(
        "marketplace_product_not_eligible",
        "Stock item not found or not eligible for marketplace listing.",
      );
    }
    return await this.upsert(actor, id, {
      publicTitle: stock.medicationName,
      regulatoryType: stock.isParapharmacy ? "parapharmacy" : "otc",
      isPubliclyVisible: false,
    });
  }

  async getByStockItemId(
    actor: PrescriptionActor,
    stockItemId: string,
  ): Promise<PharmacyMarketplaceProductListItem> {
    requirePharmacyCapability(actor, "pharmacy.marketplace.read");
    const id = parseStockItemId(stockItemId);
    const item = await this.repo.findProductByStockItemId(id, actor.tenantId);
    if (!item) {
      throw PrescriptionServiceError.notFound(
        "marketplace_product_not_found",
        "Product not found or not eligible for the pharmacy marketplace.",
      );
    }
    return item;
  }

  async upsert(
    actor: PrescriptionActor,
    stockItemId: string,
    body: UpsertPharmacyMarketplaceListingBody,
  ): Promise<PharmacyMarketplaceProductListItem> {
    requirePharmacyCapability(actor, "pharmacy.marketplace.manage");
    const id = parseStockItemId(stockItemId);
    const stock = await this.repo.findEligibleStockRow(id, actor.tenantId);
    if (!stock) {
      throw PrescriptionServiceError.notFound(
        "marketplace_product_not_eligible",
        "Stock item not found or not eligible for marketplace listing.",
      );
    }

    const existing = await this.repo.findListingByStockItemId(id, actor.tenantId);
    const regulatoryType = body.regulatoryType != null
      ? parseMarketplaceRegulationType(String(body.regulatoryType))
      : existing?.regulatoryType ?? defaultMarketplaceRegulationType();
    assertMarketplaceRegulationTypeAllowed(regulatoryType);

    const publicTitle = (body.publicTitle?.trim() || existing?.publicTitle ||
      stock.medicationName).slice(0, 500);
    if (!publicTitle) {
      throw PrescriptionServiceError.badRequest(
        "missing_public_title",
        "publicTitle is required.",
      );
    }

    const isPubliclyVisible = body.isPubliclyVisible ?? existing?.isPubliclyVisible ??
      false;

    if (isPubliclyVisible) {
      await this.entitlementService.assertPublishingEnabled(actor.tenantId);
      const guard = await this.publishGuard(id, actor.tenantId);
      if (!guard.allowed) {
        throw PrescriptionServiceError.badRequest(
          "marketplace_publish_compliance_blocked",
          guard.reasons.join(" "),
          { complianceStatus: guard.complianceStatus },
        );
      }
    }

    await this.repo.upsertListing({
      pharmacyTenantId: actor.tenantId,
      stockItemId: id,
      regulatoryType,
      publicTitle,
      publicSubtitle: normalizeOptionalString(
        body.publicSubtitle,
        existing?.publicSubtitle ?? null,
      ),
      publicDescription: normalizeOptionalString(
        body.publicDescription,
        existing?.publicDescription ?? null,
      ),
      publicPrice: parseOptionalPrice(body.publicPrice, existing?.publicPrice ?? null),
      imageUrl: normalizeOptionalString(body.imageUrl, existing?.imageUrl ?? null),
      categoryLabel: normalizeOptionalString(
        body.categoryLabel,
        existing?.categoryLabel ?? null,
      ),
      isPubliclyVisible,
      medicationCatalogId: stock.medicationCatalogId,
      status: isPubliclyVisible ? "published" : "draft",
      visibility: isPubliclyVisible ? "public" : "hidden",
      complianceStatus: isPubliclyVisible ? "eligible" : "blocked_missing_data",
      createdByUserId: actor.userId,
    });

    const updated = await this.repo.findProductByStockItemId(id, actor.tenantId);
    if (!updated) {
      throw new PrescriptionServiceError(
        500,
        "marketplace_upsert_failed",
        "Listing was saved but could not be loaded.",
      );
    }
    return updated;
  }
}

const SEGMENTS = new Set(["pharmacy", "parapharmacy"]);

function parseListQuery(
  query: ListPharmacyMarketplaceProductsQuery,
): PharmacyMarketplaceProductFilters {
  const visible = parseTruthyFlag(query.visible);
  const hidden = parseTruthyFlag(query.hidden);
  const segmentRaw = query.catalogSegment?.trim().toLowerCase();
  const subRaw = query.listingSubcategory?.trim();
  return {
    search: query.search?.trim() || null,
    catalogSegment: segmentRaw && SEGMENTS.has(segmentRaw)
      ? segmentRaw as MarketplaceCatalogSegment
      : undefined,
    listingSubcategory: subRaw && findMarketplaceSubcategoryDef(
        subRaw as MarketplaceListingSubcategory,
      )
      ? subRaw as MarketplaceListingSubcategory
      : undefined,
    visibleOnly: visible && !hidden ? true : undefined,
    hiddenOnly: hidden && !visible ? true : undefined,
    regulatoryType: query.regulatoryType
      ? parseMarketplaceRegulationType(query.regulatoryType)
      : null,
    lowStockOnly: parseTruthyFlag(query.lowStock),
    sortBy: parseSortBy(query.sortBy),
    sortDir: parseSortDir(query.sortDir),
    limit: parseLimit(query.limit),
    offset: parseOffset(query.offset),
  };
}

function parseFacetQuery(
  query: ListPharmacyMarketplaceProductsQuery,
): PharmacyMarketplaceProductFilters {
  const parsed = parseListQuery(query);
  return {
    search: parsed.search,
    regulatoryType: parsed.regulatoryType,
    lowStockOnly: parsed.lowStockOnly,
  };
}

function parseStockItemId(raw: string): string {
  const id = raw?.trim();
  if (!id || !UUID_RE.test(id)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_stock_item_id",
      "stockItemId must be a valid UUID.",
    );
  }
  return id;
}

function parseTruthyFlag(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const v = raw.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

function parseSortBy(raw: string | null | undefined): MarketplaceProductSortKey {
  const v = raw?.trim().toLowerCase();
  if (v === "visibility" || v === "updated" || v === "name") return v;
  return "name";
}

function parseSortDir(raw: string | null | undefined): "asc" | "desc" {
  return raw?.trim().toLowerCase() === "desc" ? "desc" : "asc";
}

function parseLimit(raw: number | string | null | undefined): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return DEFAULT_LIST_LIMIT;
  return Math.min(Math.floor(n), MAX_LIST_LIMIT);
}

function parseOffset(raw: number | string | null | undefined): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

function normalizeOptionalString(
  incoming: string | null | undefined,
  fallback: string | null,
): string | null {
  if (incoming === undefined) return fallback;
  if (incoming === null) return null;
  const t = incoming.trim();
  return t.length > 0 ? t : null;
}

function parseOptionalPrice(
  incoming: string | number | null | undefined,
  fallback: string | null,
): string | null {
  if (incoming === undefined) return fallback;
  if (incoming === null || incoming === "") return null;
  const n = Number(incoming);
  if (!Number.isFinite(n) || n < 0) {
    throw PrescriptionServiceError.badRequest(
      "invalid_public_price",
      "publicPrice must be a non-negative number.",
    );
  }
  return n.toFixed(2);
}

export const pharmacyMarketplaceProductService =
  new PharmacyMarketplaceProductService();
