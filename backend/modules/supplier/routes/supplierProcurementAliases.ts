/**
 * Procurement API aliases — maps user-facing paths to Track A handlers.
 * Canonical paths remain `/api/supplier/products` and `/api/supplier/orders/...`.
 */

import { Context, Router, RouterContext } from "oak";
import {
  createSupplierProductHandler,
  listSupplierProductsHandler,
} from "./supplierProducts.ts";
import {
  acknowledgeSupplierOrderHandler,
  shipSupplierOrderHandler,
} from "./supplierOrders.ts";
import { supplierCatalogService } from "../services/supplierCatalogService.ts";
import { supplierOrderFulfillmentService } from "../services/supplierOrderFulfillmentService.ts";
import type { SupplierActor } from "../types/supplierActor.ts";
import {
  buildSupplierActor,
  requireSupplierMembership,
  writeError,
} from "./supplierProcurementAliasHelpers.ts";

const router = new Router();

async function activateCatalogItemHandler(ctx: Context): Promise<void> {
  const actor = buildSupplierActor(ctx);
  if (!actor) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Authentication required" };
    return;
  }
  if (!(await requireSupplierMembership(ctx))) return;
  try {
    const itemId = ctx.params.itemId ?? "";
    const detail = await supplierCatalogService.activateProduct(actor, itemId);
    ctx.response.status = 200;
    ctx.response.body = detail;
  } catch (err) {
    writeError(ctx, err);
  }
}

async function getCatalogItemHandler(ctx: Context): Promise<void> {
  const actor = buildSupplierActor(ctx);
  if (!actor) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Authentication required" };
    return;
  }
  if (!(await requireSupplierMembership(ctx))) return;
  try {
    const detail = await supplierCatalogService.getProduct(
      actor,
      ctx.params.itemId ?? "",
    );
    ctx.response.status = 200;
    ctx.response.body = detail;
  } catch (err) {
    writeError(ctx, err);
  }
}

async function patchCatalogItemHandler(ctx: Context): Promise<void> {
  const actor = buildSupplierActor(ctx);
  if (!actor) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Authentication required" };
    return;
  }
  if (!(await requireSupplierMembership(ctx))) return;
  try {
    const body = await ctx.request.body({ type: "json" }).value;
    const detail = await supplierCatalogService.updateProduct(
      actor,
      ctx.params.itemId ?? "",
      body,
    );
    ctx.response.status = 200;
    ctx.response.body = detail;
  } catch (err) {
    writeError(ctx, err);
  }
}

async function deactivateCatalogItemHandler(ctx: Context): Promise<void> {
  const actor = buildSupplierActor(ctx);
  if (!actor) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Authentication required" };
    return;
  }
  if (!(await requireSupplierMembership(ctx))) return;
  try {
    const itemId = ctx.params.itemId ?? "";
    const detail = await supplierCatalogService.deactivateProduct(actor, itemId);
    ctx.response.status = 200;
    ctx.response.body = detail;
  } catch (err) {
    writeError(ctx, err);
  }
}

function rejectOrderHandler() {
  return async (
    ctx: RouterContext<"/api/supplier/orders/:orderId/reject">,
  ): Promise<void> => {
    const actor = buildSupplierActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    if (!(await requireSupplierMembership(ctx))) return;
    try {
      let body: { reason?: string | null } = {};
      try {
        body = await ctx.request.body({ type: "json" }).value;
      } catch {
        body = {};
      }
      const detail = await supplierOrderFulfillmentService.rejectOrder(
        actor,
        ctx.params.orderId ?? "",
        body,
      );
      ctx.response.status = 200;
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

function markDeliveredHandler() {
  return async (
    ctx: RouterContext<"/api/supplier/orders/:orderId/mark-delivered">,
  ): Promise<void> => {
    const actor = buildSupplierActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    if (!(await requireSupplierMembership(ctx))) return;
    try {
      const detail = await supplierOrderFulfillmentService.markDelivered(
        actor,
        ctx.params.orderId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// Catalogue aliases
router.get("/api/supplier/catalog", listSupplierProductsHandler());
router.post("/api/supplier/catalog", createSupplierProductHandler());
router.get("/api/supplier/catalog/:itemId", getCatalogItemHandler);
router.patch("/api/supplier/catalog/:itemId", patchCatalogItemHandler);
router.post(
  "/api/supplier/catalog/:itemId/activate",
  activateCatalogItemHandler,
);
router.post(
  "/api/supplier/catalog/:itemId/deactivate",
  deactivateCatalogItemHandler,
);

// Order lifecycle aliases (accept = acknowledge; canonical: /acknowledge, /ship, /cancel)
router.post(
  "/api/supplier/orders/:orderId/accept",
  acknowledgeSupplierOrderHandler(),
);
router.post(
  "/api/supplier/orders/:orderId/reject",
  rejectOrderHandler(),
);
router.post(
  "/api/supplier/orders/:orderId/mark-preparing",
  acknowledgeSupplierOrderHandler(),
);
router.post(
  "/api/supplier/orders/:orderId/mark-shipped",
  shipSupplierOrderHandler(),
);
router.post(
  "/api/supplier/orders/:orderId/mark-delivered",
  markDeliveredHandler(),
);

export { router as supplierProcurementAliasRoutes };
