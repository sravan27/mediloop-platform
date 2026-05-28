/**
 * Pharmacy supplier reorder routes — Inventory PR C.
 */

import { Context, Router, RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import { buildPrescriptionActor } from "./buildPrescriptionActor.ts";
import type {
  ApproveReorderProposalBody,
  CreateSupplierOrderBody,
  ReceiveSupplierOrderBody,
  RejectReorderProposalBody,
} from "../types/index.ts";
import {
  PharmacySupplierService,
  pharmacySupplierService,
} from "../services/pharmacySupplierService.ts";
const PHARMACY_ROLES = ["pharmacist", "pharmacy_owner"];

const router = new Router();
const pharmacyGuard = requireRole(PHARMACY_ROLES);

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof PrescriptionServiceError) {
    ctx.response.status = err.status;
    ctx.response.type = "json";
    ctx.response.body = {
      error: err.message,
      code: err.code,
      details: err.details,
      requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
    };
    return;
  }
  console.error("[pharmacySupplierRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function readJsonBody(ctx: Context): Promise<unknown> {
  const contentLength = ctx.request.headers.get("content-length") ?? "0";
  const contentType = ctx.request.headers.get("content-type") ?? "";
  if (contentLength === "0" || !contentType.includes("json")) {
    return {};
  }
  try {
    return await ctx.request.body({ type: "json" }).value;
  } catch {
    throw PrescriptionServiceError.badRequest(
      "invalid_json",
      "Request body must be valid JSON.",
    );
  }
}

export function listReorderProposalsHandler(
  service: PharmacySupplierService = pharmacySupplierService,
) {
  return async (ctx: Context): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const sp = ctx.request.url.searchParams;
      const page = await service.listProposals(actor, {
        status: sp.get("status"),
        limit: sp.get("limit"),
        offset: sp.get("offset"),
      });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { items: page.items };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function approveReorderProposalHandler(
  service: PharmacySupplierService = pharmacySupplierService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/reorder-proposals/:proposalId/approve">,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const body = (await readJsonBody(ctx)) as ApproveReorderProposalBody;
      const result = await service.approveProposal(
        actor,
        ctx.params.proposalId ?? "",
        body,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function rejectReorderProposalHandler(
  service: PharmacySupplierService = pharmacySupplierService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/reorder-proposals/:proposalId/reject">,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const body = (await readJsonBody(ctx)) as RejectReorderProposalBody;
      const result = await service.rejectProposal(
        actor,
        ctx.params.proposalId ?? "",
        body,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function listSupplierOrdersHandler(
  service: PharmacySupplierService = pharmacySupplierService,
) {
  return async (ctx: Context): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const sp = ctx.request.url.searchParams;
      const page = await service.listSupplierOrders(actor, {
        status: sp.get("status"),
        limit: sp.get("limit"),
        offset: sp.get("offset"),
      });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { items: page.items };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function getSupplierOrderHandler(
  service: PharmacySupplierService = pharmacySupplierService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/supplier-orders/:orderId">,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const result = await service.getSupplierOrder(
        actor,
        ctx.params.orderId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function submitSupplierOrderHandler(
  service: PharmacySupplierService = pharmacySupplierService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/supplier-orders/:orderId/submit">,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const result = await service.submitSupplierOrder(
        actor,
        ctx.params.orderId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function receiveSupplierOrderHandler(
  service: PharmacySupplierService = pharmacySupplierService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/supplier-orders/:orderId/receive">,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const body = (await readJsonBody(ctx)) as ReceiveSupplierOrderBody;
      const result = await service.receiveSupplierOrder(
        actor,
        ctx.params.orderId ?? "",
        body,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function searchPharmacySupplierProductsHandler(
  service: PharmacySupplierService = pharmacySupplierService,
) {
  return async (ctx: Context): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const sp = ctx.request.url.searchParams;
      const page = await service.searchSupplierProducts(actor, {
        search: sp.get("search"),
        supplierTenantId: sp.get("supplierTenantId"),
        regulatoryType: sp.get("regulatoryType"),
        limit: sp.get("limit"),
      });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { items: page.items };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function createSupplierOrderHandler(
  service: PharmacySupplierService = pharmacySupplierService,
) {
  return async (ctx: Context): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const body = (await readJsonBody(ctx)) as CreateSupplierOrderBody;
      const result = await service.createSupplierOrder(actor, body);
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get(
  "/api/pharmacy/suppliers/products",
  pharmacyGuard,
  searchPharmacySupplierProductsHandler(),
);

export function getPharmacySupplierCatalogHandler(
  service: PharmacySupplierService = pharmacySupplierService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/suppliers/:supplierTenantId/catalog">,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const sp = ctx.request.url.searchParams;
      const result = await service.getSupplierCatalog(
        actor,
        ctx.params.supplierTenantId ?? "",
        {
          search: sp.get("search"),
          limit: sp.get("limit"),
        },
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function cancelSupplierOrderHandler(
  service: PharmacySupplierService = pharmacySupplierService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/supplier-orders/:orderId/cancel">,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const result = await service.cancelSupplierOrder(
        actor,
        ctx.params.orderId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get(
  "/api/pharmacy/suppliers/:supplierTenantId/catalog",
  pharmacyGuard,
  getPharmacySupplierCatalogHandler(),
);
router.get(
  "/api/pharmacy/reorder-proposals",
  pharmacyGuard,
  listReorderProposalsHandler(),
);
router.post(
  "/api/pharmacy/reorder-proposals/:proposalId/approve",
  pharmacyGuard,
  approveReorderProposalHandler(),
);
router.post(
  "/api/pharmacy/reorder-proposals/:proposalId/reject",
  pharmacyGuard,
  rejectReorderProposalHandler(),
);
router.get(
  "/api/pharmacy/supplier-orders",
  pharmacyGuard,
  listSupplierOrdersHandler(),
);
router.get(
  "/api/pharmacy/supplier-orders/:orderId",
  pharmacyGuard,
  getSupplierOrderHandler(),
);
router.post(
  "/api/pharmacy/supplier-orders",
  pharmacyGuard,
  createSupplierOrderHandler(),
);
router.post(
  "/api/pharmacy/supplier-orders/:orderId/submit",
  pharmacyGuard,
  submitSupplierOrderHandler(),
);
router.post(
  "/api/pharmacy/supplier-orders/:orderId/receive",
  pharmacyGuard,
  receiveSupplierOrderHandler(),
);
router.post(
  "/api/pharmacy/supplier-orders/:orderId/cancel",
  pharmacyGuard,
  cancelSupplierOrderHandler(),
);

export const pharmacySupplierRoutes = router;
