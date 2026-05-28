/**
 * Supplier marketplace publication — entitlement + compliance + lifecycle.
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { requireSupplierCapability } from "../authorization/supplierAuthorization.ts";
import {
  canPublishSupplierCatalogItemToMarketplace,
  evaluateSupplierCatalogMarketplaceEligibility,
  loadSupplierCatalogItemForPublishGuard,
} from "../compliance/supplierMarketplacePublishGuard.ts";
import { SupplierMarketplaceListingRepository } from "../repositories/supplierMarketplaceListingRepository.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import type { SupplierMarketplaceListingRow } from "../types/supplierMarketplaceListingLifecycle.ts";
import type { SupplierMarketplaceEntitlements } from "../types/supplierMarketplaceEntitlement.ts";
import type { SupplierActor } from "../types/supplierActor.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { SupplierMarketplaceEntitlementService } from "./supplierMarketplaceEntitlementService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface PatchSupplierMarketplaceListingBody {
  title?: string;
  description?: string | null;
  publicPriceCents?: number;
  imagesJson?: unknown | null;
  category?: string;
  subcategory?: string | null;
}

export class SupplierMarketplacePublicationService {
  constructor(
    private readonly repo = new SupplierMarketplaceListingRepository(),
    private readonly entitlementService = new SupplierMarketplaceEntitlementService(),
  ) {}

  getEntitlements(
    supplierTenantId: string,
  ): Promise<SupplierMarketplaceEntitlements> {
    return this.entitlementService.getSupplierMarketplaceEntitlements(
      supplierTenantId,
    );
  }

  async listListings(
    actor: SupplierActor,
    query: { limit?: number; offset?: number; status?: string | null } = {},
  ): Promise<{ items: SupplierMarketplaceListingRow[] }> {
    requireSupplierCapability(actor, "supplier.marketplace.read");
    const items = await this.repo.listTenantListings(actor.supplierTenantId, {
      limit: query.limit,
      offset: query.offset,
      status: query.status?.trim() as SupplierMarketplaceListingRow["status"] | undefined,
    });
    return { items };
  }

  async createFromCatalog(
    actor: SupplierActor,
    catalogItemId: string,
  ): Promise<SupplierMarketplaceListingRow> {
    requireSupplierCapability(actor, "supplier.marketplace.manage");
    await this.entitlementService.assertPublishingEnabled(actor.supplierTenantId);

    const id = parseUuid(catalogItemId, "catalogItemId");
    const guardRow = await loadSupplierCatalogItemForPublishGuard(
      id,
      actor.supplierTenantId,
    );
    if (!guardRow) {
      throw PrescriptionServiceError.notFound(
        "supplier_catalog_item_not_found",
        "Catalog item not found for this supplier.",
      );
    }

    const guard = evaluateSupplierCatalogMarketplaceEligibility(guardRow);
    if (
      guard.complianceStatus === "blocked_rx" ||
      guard.complianceStatus === "blocked_secured" ||
      guard.complianceStatus === "blocked_controlled" ||
      guard.complianceStatus === "blocked_restricted"
    ) {
      throw PrescriptionServiceError.badRequest(
        "marketplace_listing_compliance_blocked",
        guard.reasons.join(" "),
        { complianceStatus: guard.complianceStatus, reasons: guard.reasons },
      );
    }

    const meta = await this.loadCatalogPublishMeta(id, actor.supplierTenantId);
    const publicPriceCents = guardRow.existingPublicPriceCents ??
      Math.round(Number(guardRow.unitPrice) * 100);

    const listing = await this.repo.upsertFromCatalog({
      supplierTenantId: actor.supplierTenantId,
      supplierCatalogItemId: id,
      title: guardRow.existingPublicTitle ?? guardRow.displayName,
      description: meta.description,
      publicPriceCents,
      currency: "EUR",
      imagesJson: meta.imagesJson,
      category: guardRow.existingCategory ?? guardRow.category ?? "General",
      subcategory: meta.subcategory,
      complianceStatus: guard.complianceStatus,
      createdByUserId: actor.userId,
    });

    await this.audit(actor, "create", listing.id, {
      action: "supplier_listing_created_from_catalog",
      catalogItemId: id,
    });

    return listing;
  }

  async patchListing(
    actor: SupplierActor,
    listingId: string,
    body: PatchSupplierMarketplaceListingBody,
  ): Promise<SupplierMarketplaceListingRow> {
    requireSupplierCapability(actor, "supplier.marketplace.manage");
    const id = parseUuid(listingId, "listingId");
    const existing = await this.repo.findListingById(id, actor.supplierTenantId);
    if (!existing) {
      throw PrescriptionServiceError.notFound("listing_not_found", "Listing not found.");
    }

    const guard = await canPublishSupplierCatalogItemToMarketplace(
      existing.supplierCatalogItemId,
      actor.supplierTenantId,
    );

    const updated = await this.repo.patchListingFields(id, actor.supplierTenantId, {
      title: body.title?.trim(),
      description: normalizeOptional(body.description),
      publicPriceCents: body.publicPriceCents,
      imagesJson: body.imagesJson,
      category: body.category?.trim(),
      subcategory: normalizeOptional(body.subcategory),
      complianceStatus: guard.complianceStatus,
    });
    if (!updated) {
      throw PrescriptionServiceError.notFound("listing_not_found", "Listing not found.");
    }

    await this.audit(actor, "update", updated.id, { action: "supplier_listing_updated" });
    return updated;
  }

  async publishListing(
    actor: SupplierActor,
    listingId: string,
  ): Promise<SupplierMarketplaceListingRow> {
    requireSupplierCapability(actor, "supplier.marketplace.manage");
    await this.entitlementService.assertPublishingEnabled(actor.supplierTenantId);

    const id = parseUuid(listingId, "listingId");
    const existing = await this.repo.findListingById(id, actor.supplierTenantId);
    if (!existing) {
      throw PrescriptionServiceError.notFound("listing_not_found", "Listing not found.");
    }

    const guard = await canPublishSupplierCatalogItemToMarketplace(
      existing.supplierCatalogItemId,
      actor.supplierTenantId,
    );
    if (!guard.allowed) {
      await this.repo.patchListingFields(id, actor.supplierTenantId, {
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
      supplierTenantId: actor.supplierTenantId,
      status: "published",
      visibility: "public",
      complianceStatus: "eligible",
      publishedAt: now,
      unpublishedAt: null,
    });
    if (!updated) {
      throw PrescriptionServiceError.notFound("listing_not_found", "Listing not found.");
    }

    await this.audit(actor, "update", updated.id, { action: "supplier_listing_published" });
    return updated;
  }

  async unpublishListing(
    actor: SupplierActor,
    listingId: string,
  ): Promise<SupplierMarketplaceListingRow> {
    requireSupplierCapability(actor, "supplier.marketplace.manage");
    const id = parseUuid(listingId, "listingId");
    const now = new Date().toISOString();
    const updated = await this.repo.setListingPublicationState({
      listingId: id,
      supplierTenantId: actor.supplierTenantId,
      status: "unpublished",
      visibility: "hidden",
      complianceStatus: "eligible",
      publishedAt: null,
      unpublishedAt: now,
    });
    if (!updated) {
      throw PrescriptionServiceError.notFound("listing_not_found", "Listing not found.");
    }

    await this.audit(actor, "update", updated.id, { action: "supplier_listing_unpublished" });
    return updated;
  }

  async getCatalogPublishGuard(actor: SupplierActor, catalogItemId: string) {
    requireSupplierCapability(actor, "supplier.marketplace.read");
    const id = parseUuid(catalogItemId, "catalogItemId");
    return await canPublishSupplierCatalogItemToMarketplace(
      id,
      actor.supplierTenantId,
    );
  }

  private async loadCatalogPublishMeta(
    catalogItemId: string,
    supplierTenantId: string,
  ): Promise<{
    description: string | null;
    subcategory: string | null;
    imagesJson: unknown | null;
  }> {
    const { rows } = await postgresService.query(
      `SELECT description, subcategory, images_json
         FROM b2b_supplier_products
        WHERE id = $1 AND supplier_tenant_id = $2`,
      [catalogItemId, supplierTenantId],
    );
    if (rows.length === 0) {
      return { description: null, subcategory: null, imagesJson: null };
    }
    const row = rows[0] as Record<string, unknown>;
    return {
      description: row.description != null ? String(row.description) : null,
      subcategory: row.subcategory != null ? String(row.subcategory) : null,
      imagesJson: row.images_json ?? null,
    };
  }

  private async audit(
    actor: SupplierActor,
    action: "create" | "update",
    listingId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await logFhirAuditEvent({
      actorUserId: actor.userId,
      tenantId: actor.supplierTenantId,
      actorTenantId: actor.supplierTenantId,
      actorRole: actor.role,
      action,
      resourceType: "SupplierMarketplaceListing",
      resourceId: listingId,
      purpose: "supplier_marketplace_publication",
      outcome: "success",
      metadata,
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

export const supplierMarketplacePublicationService =
  new SupplierMarketplacePublicationService();
