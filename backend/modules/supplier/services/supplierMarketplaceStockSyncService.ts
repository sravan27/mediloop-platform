/**
 * Write-time sync hooks when supplier catalog stock changes.
 *
 * Does not mutate listing publish state — public visibility is enforced at
 * read/validation time. Emits outbox events for downstream consumers.
 */

import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  parseAvailableQuantity,
  resolveSupplierMarketplaceAvailability,
  type ResolvedSupplierMarketplaceAvailability,
  type SupplierCatalogAvailabilityInput,
} from "./supplierMarketplaceAvailability.ts";
import { recordSupplierAnalyticsEvent } from "../../marketplace/services/marketplaceSupplierAnalyticsRecorder.ts";
import { emitSupplierStockWebhook } from "../../marketplace/services/marketplaceSupplierWebhookEventBridge.ts";

type Querier = Pick<QueryRunner, "query">;

export interface CatalogStockSnapshot extends SupplierCatalogAvailabilityInput {
  catalogItemId: string;
  supplierTenantId: string;
  supplierSku: string;
}

export interface StockSyncResult {
  listingsChecked: number;
  stockSyncedEvents: number;
  lowStockEvents: number;
}

async function loadCatalogStockSnapshot(
  catalogItemId: string,
  supplierTenantId: string,
  runner: Querier = postgresService,
): Promise<CatalogStockSnapshot | null> {
  const { rows } = await runner.query(
    `SELECT id::text AS catalog_item_id,
            supplier_tenant_id::text,
            supplier_sku,
            available_quantity::text AS available_quantity,
            availability_status
       FROM b2b_supplier_products
      WHERE id = $1::uuid AND supplier_tenant_id = $2::uuid`,
    [catalogItemId, supplierTenantId],
  );
  if (!rows.length) return null;
  const row = rows[0] as Record<string, unknown>;
  return {
    catalogItemId: String(row.catalog_item_id),
    supplierTenantId: String(row.supplier_tenant_id),
    supplierSku: String(row.supplier_sku),
    availableQuantity: parseAvailableQuantity(
      row.available_quantity as string | null,
    ),
    availabilityStatus: String(row.availability_status) as CatalogStockSnapshot["availabilityStatus"],
  };
}

async function listLinkedPublishedListings(
  catalogItemId: string,
  supplierTenantId: string,
  runner: Querier,
): Promise<Array<{ listingId: string; status: string }>> {
  const { rows } = await runner.query(
    `SELECT id::text AS listing_id, status
       FROM supplier_marketplace_listings
      WHERE supplier_catalog_item_id = $1::uuid
        AND supplier_tenant_id = $2::uuid
        AND status = 'published'`,
    [catalogItemId, supplierTenantId],
  );
  return (rows as Record<string, unknown>[]).map((row) => ({
    listingId: String(row.listing_id),
    status: String(row.status),
  }));
}

function availabilityChanged(
  before: ResolvedSupplierMarketplaceAvailability,
  after: ResolvedSupplierMarketplaceAvailability,
): boolean {
  return before.isPubliclyAvailable !== after.isPubliclyAvailable ||
    before.publicLabel !== after.publicLabel ||
    before.maxPurchasableQuantity !== after.maxPurchasableQuantity;
}

export class SupplierMarketplaceStockSyncService {
  constructor(
    private readonly outbox: OutboxRepository = new OutboxRepository(),
  ) {}

  resolveAvailability(
    input: SupplierCatalogAvailabilityInput,
  ): ResolvedSupplierMarketplaceAvailability {
    return resolveSupplierMarketplaceAvailability(input);
  }

  async syncAfterCatalogStockChange(
    input: {
      catalogItemId: string;
      supplierTenantId: string;
      previous?: SupplierCatalogAvailabilityInput | null;
    },
    runner: Querier = postgresService,
  ): Promise<StockSyncResult> {
    const snapshot = await loadCatalogStockSnapshot(
      input.catalogItemId,
      input.supplierTenantId,
      runner,
    );
    if (!snapshot) {
      return { listingsChecked: 0, stockSyncedEvents: 0, lowStockEvents: 0 };
    }

    const after = resolveSupplierMarketplaceAvailability(snapshot);
    const before = input.previous
      ? resolveSupplierMarketplaceAvailability(input.previous)
      : after;

    const listings = await listLinkedPublishedListings(
      input.catalogItemId,
      input.supplierTenantId,
      runner,
    );

    let stockSyncedEvents = 0;
    let lowStockEvents = 0;

    if (listings.length && availabilityChanged(before, after)) {
      for (const listing of listings) {
        await this.outbox.appendEvent(
          {
            eventType: "supplier_marketplace.stock_synced",
            aggregateType: "supplier_marketplace_listing",
            aggregateId: listing.listingId,
            tenantId: input.supplierTenantId,
            payload: {
              listingId: listing.listingId,
              catalogItemId: input.catalogItemId,
              supplierSku: snapshot.supplierSku,
              previousPublicLabel: before.publicLabel,
              publicLabel: after.publicLabel,
              isPubliclyAvailable: after.isPubliclyAvailable,
              maxPurchasableQuantity: after.maxPurchasableQuantity,
            },
            metadata: { syncTrigger: "catalog_stock_change" },
          },
          runner,
        );
        stockSyncedEvents++;
      }
    }

    if (
      after.publicLabel === "limited" &&
      snapshot.availableQuantity != null &&
      snapshot.availableQuantity > 0
    ) {
      await this.outbox.appendEvent(
        {
          eventType: "supplier_marketplace.low_stock_detected",
          aggregateType: "b2b_supplier_product",
          aggregateId: input.catalogItemId,
          tenantId: input.supplierTenantId,
          payload: {
            catalogItemId: input.catalogItemId,
            supplierSku: snapshot.supplierSku,
            availableQuantity: snapshot.availableQuantity,
            publicLabel: after.publicLabel,
          },
          metadata: {},
        },
        runner,
      );
      lowStockEvents++;
      emitSupplierStockWebhook("marketplace.stock.low", {
        sellerTenantId: input.supplierTenantId,
        catalogItemId: input.catalogItemId,
        supplierSku: snapshot.supplierSku,
        availableQuantity: snapshot.availableQuantity,
        publicLabel: after.publicLabel,
      });

      const listings = await listLinkedPublishedListings(
        input.catalogItemId,
        input.supplierTenantId,
        runner,
      );
      for (const listing of listings) {
        recordSupplierAnalyticsEvent({
          sellerTenantId: input.supplierTenantId,
          listingId: listing.listingId,
          productId: input.catalogItemId,
          eventType: "low_stock",
          metadata: {
            availableQuantity: snapshot.availableQuantity,
            publicLabel: after.publicLabel,
          },
        });
      }
    }

    if (
      after.publicLabel === "out_of_stock" &&
      before.publicLabel !== "out_of_stock"
    ) {
      emitSupplierStockWebhook("marketplace.stock.out", {
        sellerTenantId: input.supplierTenantId,
        catalogItemId: input.catalogItemId,
        supplierSku: snapshot.supplierSku,
        availableQuantity: snapshot.availableQuantity,
        publicLabel: after.publicLabel,
      });
    }

    return {
      listingsChecked: listings.length,
      stockSyncedEvents,
      lowStockEvents,
    };
  }
}

export const supplierMarketplaceStockSyncService =
  new SupplierMarketplaceStockSyncService();
