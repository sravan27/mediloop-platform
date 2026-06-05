/**
 * PR-18 — Supplier integration API (/api/supplier/v1/*).
 */

import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { resolveMarketplaceSupplierApiPrincipal } from "./resolveMarketplaceSupplierApiPrincipal.ts";
import {
  MarketplaceSupplierV1CatalogService,
  marketplaceSupplierV1CatalogService,
} from "../services/marketplaceSupplierV1CatalogService.ts";
import {
  MarketplaceSupplierV1StockService,
  marketplaceSupplierV1StockService,
} from "../services/marketplaceSupplierV1StockService.ts";
import {
  MarketplaceSupplierV1OrdersService,
  marketplaceSupplierV1OrdersService,
} from "../services/marketplaceSupplierV1OrdersService.ts";
import type { CatalogImportBatchInput } from "../../supplier/types/catalogImport.ts";

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof PrescriptionServiceError) {
    ctx.response.status = err.status;
    ctx.response.type = "json";
    ctx.response.body = {
      error: err.message,
      code: err.code,
      details: err.details,
    };
    return;
  }
  console.error("[supplierV1Api] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

export function createSupplierV1ApiRoutes(deps?: {
  catalog?: MarketplaceSupplierV1CatalogService;
  stock?: MarketplaceSupplierV1StockService;
  orders?: MarketplaceSupplierV1OrdersService;
}): Router {
  const catalog = deps?.catalog ?? marketplaceSupplierV1CatalogService;
  const stock = deps?.stock ?? marketplaceSupplierV1StockService;
  const orders = deps?.orders ?? marketplaceSupplierV1OrdersService;
  const router = new Router();

  router.get(
    "/api/supplier/v1/catalog/products",
    async (ctx: Context) => {
      try {
        const principal = await resolveMarketplaceSupplierApiPrincipal(
          ctx,
          "supplier.catalog.read",
        );
        const url = ctx.request.url;
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await catalog.listProducts(principal, {
          status: url.searchParams.get("status"),
          availabilityStatus: url.searchParams.get("availabilityStatus"),
          limit: url.searchParams.get("limit"),
          offset: url.searchParams.get("offset"),
        });
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/supplier/v1/catalog/products/import",
    async (ctx: Context) => {
      try {
        const principal = await resolveMarketplaceSupplierApiPrincipal(
          ctx,
          "supplier.catalog.write",
        );
        const body = await ctx.request.body({ type: "json" }).value as
          CatalogImportBatchInput;
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await catalog.importProducts(principal, body);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.patch(
    "/api/supplier/v1/catalog/products/:productId",
    async (ctx: Context) => {
      try {
        const principal = await resolveMarketplaceSupplierApiPrincipal(
          ctx,
          "supplier.catalog.write",
        );
        const body = await ctx.request.body({ type: "json" }).value;
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = {
          product: await catalog.updateProduct(
            principal,
            ctx.params.productId ?? "",
            body,
          ),
        };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post("/api/supplier/v1/stock/update", async (ctx: Context) => {
    try {
      const principal = await resolveMarketplaceSupplierApiPrincipal(
        ctx,
        "supplier.stock.write",
      );
      const body = await ctx.request.body({ type: "json" }).value;
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await stock.updateStock(principal, body);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.get("/api/supplier/v1/orders", async (ctx: Context) => {
    try {
      const principal = await resolveMarketplaceSupplierApiPrincipal(
        ctx,
        "supplier.orders.read",
      );
      const url = ctx.request.url;
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await orders.listOrders(principal, {
        limit: url.searchParams.get("limit"),
        offset: url.searchParams.get("offset"),
      });
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.get(
    "/api/supplier/v1/orders/:orderId",
    async (ctx: Context) => {
      try {
        const principal = await resolveMarketplaceSupplierApiPrincipal(
          ctx,
          "supplier.orders.read",
        );
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = {
          order: await orders.getOrder(
            principal,
            ctx.params.orderId ?? "",
          ),
        };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const supplierV1ApiRoutes = createSupplierV1ApiRoutes();
