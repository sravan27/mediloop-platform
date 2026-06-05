/**
 * PR-18 — Supplier v1 stock update API (reuses PR-6 stock sync engine).
 */

import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { withTransaction } from "../../../shared/services/transaction.ts";
import {
  B2bSupplierProductRepository,
  b2bSupplierProductRepository,
} from "../../supplier/repositories/b2bSupplierProductRepository.ts";
import {
  deriveAvailabilityStatusFromQuantity,
  parseAvailableQuantity,
} from "../../supplier/services/supplierMarketplaceAvailability.ts";
import {
  SupplierMarketplaceStockSyncService,
  supplierMarketplaceStockSyncService,
} from "../../supplier/services/supplierMarketplaceStockSyncService.ts";
import type { B2bProductAvailabilityStatus } from "../../supplier/types/b2bSupplierProduct.ts";
import type { MarketplaceSupplierApiPrincipal } from "../routes/resolveMarketplaceSupplierApiPrincipal.ts";

export type StockUpdateItem = {
  supplierSku: string;
  availableQuantity: number;
  availabilityStatus?: B2bProductAvailabilityStatus;
};

export type StockUpdateResult = {
  updated: number;
  notFound: string[];
  errors: Array<{ supplierSku: string; message: string }>;
};

function parseAvailabilityStatus(
  raw: string | undefined,
  quantity: number,
): B2bProductAvailabilityStatus {
  if (raw?.trim()) {
    const v = raw.trim();
    if (
      v === "available" ||
      v === "limited" ||
      v === "out_of_stock" ||
      v === "discontinued"
    ) {
      return v;
    }
    throw new Error(`Invalid availabilityStatus: ${raw}`);
  }
  return deriveAvailabilityStatusFromQuantity(quantity) ?? "available";
}

export class MarketplaceSupplierV1StockService {
  constructor(
    private readonly productRepo: B2bSupplierProductRepository =
      b2bSupplierProductRepository,
    private readonly stockSync: SupplierMarketplaceStockSyncService =
      supplierMarketplaceStockSyncService,
    private readonly txRunner: typeof withTransaction = withTransaction,
  ) {}

  async updateStock(
    principal: MarketplaceSupplierApiPrincipal,
    body: { items?: StockUpdateItem[] },
  ): Promise<StockUpdateResult> {
    const items = body.items ?? [];
    if (!Array.isArray(items) || items.length === 0) {
      throw PrescriptionServiceError.badRequest(
        "empty_stock_update",
        "items array is required.",
      );
    }
    if (items.length > 500) {
      throw PrescriptionServiceError.badRequest(
        "stock_update_too_large",
        "Cannot update more than 500 items per request.",
      );
    }

    const result: StockUpdateResult = {
      updated: 0,
      notFound: [],
      errors: [],
    };

    await this.txRunner(async (runner) => {
      for (const item of items) {
        const sku = item.supplierSku?.trim();
        if (!sku) {
          result.errors.push({
            supplierSku: item.supplierSku ?? "",
            message: "supplierSku is required.",
          });
          continue;
        }
        const qty = Number(item.availableQuantity);
        if (!Number.isFinite(qty) || qty < 0) {
          result.errors.push({
            supplierSku: sku,
            message: "availableQuantity must be a non-negative number.",
          });
          continue;
        }
        try {
          const existing = await this.productRepo.findBySkuForSupplier(
            principal.sellerTenantId,
            sku,
            runner,
          );
          if (!existing) {
            result.notFound.push(sku);
            continue;
          }
          const availabilityStatus = parseAvailabilityStatus(
            item.availabilityStatus,
            qty,
          );
          const previous = {
            availableQuantity: parseAvailableQuantity(
              existing.availableQuantity,
            ),
            availabilityStatus: existing.availabilityStatus,
          };
          await this.productRepo.update(
            existing.id,
            principal.sellerTenantId,
            {
              availableQuantity: qty,
              availabilityStatus,
            },
            runner,
          );
          await this.stockSync.syncAfterCatalogStockChange(
            {
              catalogItemId: existing.id,
              supplierTenantId: principal.sellerTenantId,
              previous,
            },
            runner,
          );
          result.updated++;
        } catch (e) {
          result.errors.push({
            supplierSku: sku,
            message: e instanceof Error ? e.message : String(e),
          });
        }
      }
    });

    return result;
  }
}

export const marketplaceSupplierV1StockService =
  new MarketplaceSupplierV1StockService();
