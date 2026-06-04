/**
 * PR-6 — Supplier catalog stock sync outbox (unit).
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { SupplierMarketplaceStockSyncService } from "../../../backend/modules/supplier/services/supplierMarketplaceStockSyncService.ts";
import type { OutboxRepository } from "../../../backend/modules/shared/events/outboxRepository.ts";

const CATALOG = "11111111-1111-4111-8111-111111111111";
const SUPPLIER = "22222222-2222-4222-8222-222222222222";
const LISTING = "33333333-3333-4333-8333-333333333333";

function makeRunner(catalogQty: number | null, listingStatus = "published") {
  return {
    query: async (sql: string, params?: unknown[]) => {
      if (sql.includes("FROM b2b_supplier_products")) {
        return {
          rows: [{
            catalog_item_id: CATALOG,
            supplier_tenant_id: SUPPLIER,
            supplier_sku: "SKU-1",
            available_quantity: catalogQty == null ? null : String(catalogQty),
            availability_status: catalogQty === 0 ? "out_of_stock" : "available",
          }],
        };
      }
      if (sql.includes("FROM supplier_marketplace_listings")) {
        return listingStatus === "published"
          ? { rows: [{ listing_id: LISTING, status: "published" }] }
          : { rows: [] };
      }
      return { rows: [] };
    },
  };
}

Deno.test("stock sync emits stock_synced when published listing availability changes", async () => {
  const events: string[] = [];
  const outbox = {
    appendEvent: (input: { eventType: string }) => {
      events.push(input.eventType);
      return Promise.resolve({} as never);
    },
  } as unknown as OutboxRepository;

  const service = new SupplierMarketplaceStockSyncService(outbox);
  const result = await service.syncAfterCatalogStockChange(
    {
      catalogItemId: CATALOG,
      supplierTenantId: SUPPLIER,
      previous: { availableQuantity: 20, availabilityStatus: "available" },
    },
    makeRunner(0),
  );

  assertEquals(result.stockSyncedEvents, 1);
  assertEquals(events.includes("supplier_marketplace.stock_synced"), true);
});

Deno.test("stock sync emits low_stock_detected for limited band", async () => {
  const events: string[] = [];
  const outbox = {
    appendEvent: (input: { eventType: string }) => {
      events.push(input.eventType);
      return Promise.resolve({} as never);
    },
  } as unknown as OutboxRepository;

  const service = new SupplierMarketplaceStockSyncService(outbox);
  await service.syncAfterCatalogStockChange(
    {
      catalogItemId: CATALOG,
      supplierTenantId: SUPPLIER,
      previous: { availableQuantity: 20, availabilityStatus: "available" },
    },
    makeRunner(5),
  );

  assertEquals(events.includes("supplier_marketplace.low_stock_detected"), true);
});

Deno.test("stock sync skips events when no published listing", async () => {
  const events: string[] = [];
  const outbox = {
    appendEvent: (input: { eventType: string }) => {
      events.push(input.eventType);
      return Promise.resolve({} as never);
    },
  } as unknown as OutboxRepository;

  const service = new SupplierMarketplaceStockSyncService(outbox);
  const result = await service.syncAfterCatalogStockChange(
    {
      catalogItemId: CATALOG,
      supplierTenantId: SUPPLIER,
      previous: { availableQuantity: 20, availabilityStatus: "available" },
    },
    makeRunner(0, "draft"),
  );

  assertEquals(result.stockSyncedEvents, 0);
  assertEquals(events.length, 0);
});
