/**
 * PR-18 — Supplier v1 catalog API (reuses B2B catalog import + catalogue service).
 */

import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  SupplierCatalogImportService,
  supplierCatalogImportService,
  type CatalogImportPrincipal,
} from "../../supplier/services/supplierCatalogImportService.ts";
import {
  SupplierCatalogService,
  supplierCatalogService,
} from "../../supplier/services/supplierCatalogService.ts";
import type { CatalogImportBatchInput } from "../../supplier/types/catalogImport.ts";
import type { UpdateB2bProductBody } from "../../supplier/services/supplierCatalogService.ts";
import type { MarketplaceSupplierApiPrincipal } from "../routes/resolveMarketplaceSupplierApiPrincipal.ts";

function toCatalogImportPrincipal(
  principal: MarketplaceSupplierApiPrincipal,
): CatalogImportPrincipal {
  return {
    supplierTenantId: principal.sellerTenantId,
    userId: null,
    membershipId: null,
    role: "supplier_api_key",
    authMode: "api_key",
    apiKeyId: principal.apiKeyId,
  };
}

export class MarketplaceSupplierV1CatalogService {
  constructor(
    private readonly importService: SupplierCatalogImportService =
      supplierCatalogImportService,
    private readonly catalogService: SupplierCatalogService =
      supplierCatalogService,
  ) {}

  listProducts(
    principal: MarketplaceSupplierApiPrincipal,
    query: {
      status?: string | null;
      availabilityStatus?: string | null;
      limit?: number | string | null;
      offset?: number | string | null;
    },
  ) {
    return this.catalogService.listProductsForApiKey(
      principal.sellerTenantId,
      query,
    );
  }

  importProducts(
    principal: MarketplaceSupplierApiPrincipal,
    body: CatalogImportBatchInput,
  ) {
    return this.importService.importBatch(
      toCatalogImportPrincipal(principal),
      body,
    );
  }

  async updateProduct(
    principal: MarketplaceSupplierApiPrincipal,
    productId: string,
    body: UpdateB2bProductBody,
  ) {
    try {
      return await this.catalogService.updateProductForApiKey(
        principal.sellerTenantId,
        productId,
        body,
      );
    } catch (e) {
      if (
        e instanceof PrescriptionServiceError &&
        e.code === "supplier_product_not_found"
      ) {
        throw PrescriptionServiceError.notFound(
          "product_not_found",
          "Catalog product does not exist for this supplier.",
        );
      }
      throw e;
    }
  }
}

export const marketplaceSupplierV1CatalogService =
  new MarketplaceSupplierV1CatalogService();
