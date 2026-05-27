/**
 * Pharmacy marketplace publication — entitlement + compliance + lifecycle.
 *
 * Routes: /api/pharmacy/marketplace/*
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import {
  assertMarketplaceRegulationTypeAllowed,
  defaultMarketplaceRegulationType,
  parseMarketplaceRegulationType,
} from "../compliance/pharmacyMarketplaceCompliance.ts";
import {
  canPublishStockItemToMarketplace,
  evaluateMarketplaceStockEligibility,
  loadStockRowForPublishGuard,
} from "../compliance/pharmacyMarketplacePublishGuard.ts";
import { PharmacyMarketplaceListingRepository } from "../repositories/pharmacyMarketplaceListingRepository.ts";
import type { PharmacyMarketplaceListingRow } from "../types/pharmacyMarketplaceListingLifecycle.ts";
import type { PharmacyMarketplaceEntitlements } from "../types/pharmacyMarketplaceEntitlement.ts";
import type { UpsertPharmacyMarketplaceListingBody } from "../types/pharmacyMarketplaceProduct.ts";
import { PharmacyMarketplaceEntitlementService } from "./pharmacyMarketplaceEntitlementService.ts";
import { PrescriptionServiceError } from "./errors.ts";
import { requirePharmacyCapability } from "../authorization/pharmacyAuthorization.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface PatchMarketplaceListingBody {
  publicTitle?: string;
  publicSubtitle?: string | null;
  publicDescription?: string | null;
  publicPrice?: string | number | null;
  imageUrl?: string | null;
  categoryLabel?: string | null;
  regulatoryType?: string;
}

export class PharmacyMarketplacePublicationService {
  constructor(
    private readonly repo = new PharmacyMarketplaceListingRepository(),
    private readonly entitlementService = new PharmacyMarketplaceEntitlementService(),
  ) {}

  getEntitlements(pharmacyTenantId: string): Promise<PharmacyMarketplaceEntitlements> {
    return this.entitlementService.getPharmacyMarketplaceEntitlements(pharmacyTenantId);
  }

  async listListings(
    actor: PrescriptionActor,
    query: { limit?: number; offset?: number; status?: string | null } = {},
  ): Promise<{ items: PharmacyMarketplaceListingRow[] }> {
    requirePharmacyCapability(actor, "pharmacy.marketplace.read");
    const items = await this.repo.listTenantListings(actor.tenantId, {
      limit: query.limit,
      offset: query.offset,
      status: query.status?.trim() as PharmacyMarketplaceListingRow["status"] | undefined,
    });
    return { items };
  }

  async createFromStock(
    actor: PrescriptionActor,
    stockItemId: string,
  ): Promise<PharmacyMarketplaceListingRow> {
    requirePharmacyCapability(actor, "pharmacy.marketplace.manage");
    await this.entitlementService.assertPublishingEnabled(actor.tenantId);

    const id = parseUuid(stockItemId, "stockItemId");
    const stockRow = await loadStockRowForPublishGuard(id, actor.tenantId);
    if (!stockRow) {
      throw PrescriptionServiceError.notFound(
        "marketplace_stock_not_found",
        "Stock item not found for this pharmacy.",
      );
    }
    const guard = evaluateMarketplaceStockEligibility(stockRow);
    if (
      guard.complianceStatus === "blocked_rx" ||
      guard.complianceStatus === "blocked_secured" ||
      guard.complianceStatus === "blocked_controlled"
    ) {
      throw PrescriptionServiceError.badRequest(
        "marketplace_listing_compliance_blocked",
        guard.reasons.join(" "),
        { complianceStatus: guard.complianceStatus, reasons: guard.reasons },
      );
    }

    const stock = await this.repo.findEligibleStockRow(id, actor.tenantId);

    const regulatoryType = stock?.isParapharmacy
      ? parseMarketplaceRegulationType("parapharmacy")
      : defaultMarketplaceRegulationType();
    assertMarketplaceRegulationTypeAllowed(regulatoryType);

    const listing = await this.repo.upsertListing({
      pharmacyTenantId: actor.tenantId,
      stockItemId: id,
      medicationCatalogId: stock?.medicationCatalogId ?? stockRow.medicationCatalogId,
      regulatoryType,
      publicTitle: stock?.medicationName ?? stockRow.medicationName,
      publicSubtitle: null,
      publicDescription: null,
      publicPrice: stock?.salePrice != null ? stock.salePrice.toFixed(2) : null,
      imageUrl: null,
      categoryLabel: null,
      isPubliclyVisible: false,
      status: "draft",
      visibility: "hidden",
      complianceStatus: guard.complianceStatus,
      createdByUserId: actor.userId,
    });

    await this.audit(actor, "create", listing.stockItemId, listing.id, {
      action: "listing_created_from_stock",
    });

    const row = await this.repo.findListingById(listing.id, actor.tenantId);
    if (!row) {
      throw new PrescriptionServiceError(500, "listing_load_failed", "Listing could not be loaded.");
    }
    return row;
  }

  async patchListing(
    actor: PrescriptionActor,
    listingId: string,
    body: PatchMarketplaceListingBody,
  ): Promise<PharmacyMarketplaceListingRow> {
    requirePharmacyCapability(actor, "pharmacy.marketplace.manage");
    const id = parseUuid(listingId, "listingId");
    const existing = await this.repo.findListingById(id, actor.tenantId);
    if (!existing) {
      throw PrescriptionServiceError.notFound("listing_not_found", "Listing not found.");
    }

    const guard = await canPublishStockItemToMarketplace(
      existing.stockItemId,
      actor.tenantId,
    );

    const regulatoryType = body.regulatoryType != null
      ? parseMarketplaceRegulationType(String(body.regulatoryType))
      : undefined;
    if (regulatoryType) assertMarketplaceRegulationTypeAllowed(regulatoryType);

    const updated = await this.repo.patchListingFields(id, actor.tenantId, {
      publicTitle: body.publicTitle?.trim(),
      publicSubtitle: normalizeOptional(body.publicSubtitle),
      publicDescription: normalizeOptional(body.publicDescription),
      publicPrice: body.publicPrice != null ? parsePrice(body.publicPrice) : undefined,
      imageUrl: normalizeOptional(body.imageUrl),
      categoryLabel: normalizeOptional(body.categoryLabel),
      regulatoryType,
      complianceStatus: guard.complianceStatus,
    });
    if (!updated) {
      throw PrescriptionServiceError.notFound("listing_not_found", "Listing not found.");
    }

    await this.audit(actor, "update", updated.stockItemId, updated.id, {
      action: "listing_updated",
    });
    return updated;
  }

  async publishListing(
    actor: PrescriptionActor,
    listingId: string,
  ): Promise<PharmacyMarketplaceListingRow> {
    requirePharmacyCapability(actor, "pharmacy.marketplace.manage");
    await this.entitlementService.assertPublishingEnabled(actor.tenantId);

    const id = parseUuid(listingId, "listingId");
    const existing = await this.repo.findListingById(id, actor.tenantId);
    if (!existing) {
      throw PrescriptionServiceError.notFound("listing_not_found", "Listing not found.");
    }

    const guard = await canPublishStockItemToMarketplace(
      existing.stockItemId,
      actor.tenantId,
    );
    if (!guard.allowed) {
      await this.repo.patchListingFields(id, actor.tenantId, {
        complianceStatus: guard.complianceStatus,
      });
      throw PrescriptionServiceError.badRequest(
        "marketplace_publish_compliance_blocked",
        guard.reasons.join(" "),
        { complianceStatus: guard.complianceStatus },
      );
    }

    const now = new Date().toISOString();
    const updated = await this.repo.setListingPublicationState({
      listingId: id,
      pharmacyTenantId: actor.tenantId,
      status: "published",
      visibility: "public",
      complianceStatus: "eligible",
      isPubliclyVisible: true,
      publishedAt: now,
      unpublishedAt: null,
    });
    if (!updated) {
      throw PrescriptionServiceError.notFound("listing_not_found", "Listing not found.");
    }

    await this.audit(actor, "update", updated.stockItemId, updated.id, {
      action: "listing_published",
    });
    return updated;
  }

  async unpublishListing(
    actor: PrescriptionActor,
    listingId: string,
  ): Promise<PharmacyMarketplaceListingRow> {
    requirePharmacyCapability(actor, "pharmacy.marketplace.manage");
    const id = parseUuid(listingId, "listingId");
    const now = new Date().toISOString();
    const updated = await this.repo.setListingPublicationState({
      listingId: id,
      pharmacyTenantId: actor.tenantId,
      status: "unpublished",
      visibility: "hidden",
      complianceStatus: "eligible",
      isPubliclyVisible: false,
      publishedAt: null,
      unpublishedAt: now,
    });
    if (!updated) {
      throw PrescriptionServiceError.notFound("listing_not_found", "Listing not found.");
    }

    await this.audit(actor, "update", updated.stockItemId, updated.id, {
      action: "listing_unpublished",
    });
    return updated;
  }

  /** Re-evaluate compliance for browse UI (no side effects). */
  async getStockPublishGuard(
    actor: PrescriptionActor,
    stockItemId: string,
  ) {
    requirePharmacyCapability(actor, "pharmacy.marketplace.read");
    const id = parseUuid(stockItemId, "stockItemId");
    return await canPublishStockItemToMarketplace(id, actor.tenantId);
  }

  private async audit(
    actor: PrescriptionActor,
    action: "create" | "update",
    stockItemId: string,
    listingId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await logFhirAuditEvent({
      actorUserId: actor.userId,
      tenantId: actor.tenantId,
      actorTenantId: actor.tenantId,
      actorRole: actor.role,
      action,
      resourceType: "PharmacyMarketplaceListing",
      resourceId: listingId,
      purpose: "pharmacy_marketplace_publication",
      outcome: "success",
      metadata: { stockItemId, ...metadata },
    });
  }
}

function parseUuid(raw: string, field: string): string {
  const id = raw?.trim();
  if (!id || !UUID_RE.test(id)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_id",
      `${field} must be a valid UUID.`,
    );
  }
  return id;
}

function normalizeOptional(
  v: string | null | undefined,
): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  const t = v.trim();
  return t.length > 0 ? t : null;
}

function parsePrice(raw: string | number): string {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    throw PrescriptionServiceError.badRequest(
      "invalid_public_price",
      "publicPrice must be a non-negative number.",
    );
  }
  return n.toFixed(2);
}

export const pharmacyMarketplacePublicationService =
  new PharmacyMarketplacePublicationService();
