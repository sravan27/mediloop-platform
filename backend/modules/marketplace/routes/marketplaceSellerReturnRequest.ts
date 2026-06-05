/**
 * PR-12 — Seller return review routes.
 */

import { Context, Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { buildMarketplaceSellerActor } from "./buildMarketplaceSellerActor.ts";
import {
  marketplaceReturnRequestService,
  MarketplaceReturnRequestService,
} from "../services/marketplaceReturnRequestService.ts";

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
  console.error("[marketplaceSellerReturnRequestRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function requireSellerActor(ctx: Context) {
  const actor = await buildMarketplaceSellerActor(ctx);
  if (!actor) {
    ctx.response.status = 401;
    ctx.response.type = "json";
    ctx.response.body = {
      error: "Authentication required",
      detail:
        "Active pharmacy or supplier workspace context is required (X-Mediloop-Tenant-Id + X-Mediloop-Membership-Id).",
    };
    return null;
  }
  return actor;
}

async function readJsonBody(ctx: Context): Promise<Record<string, unknown>> {
  try {
    const contentLength = ctx.request.headers.get("content-length") ?? "0";
    const contentType = ctx.request.headers.get("content-type") ?? "";
    if (contentLength === "0" || !contentType.includes("json")) return {};
    return await ctx.request.body({ type: "json" }).value as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function createMarketplaceSellerReturnRequestRoutes(
  service: MarketplaceReturnRequestService = marketplaceReturnRequestService(),
): Router {
  const router = new Router();

  router.get("/api/marketplace/seller/returns", async (ctx: Context) => {
    const actor = await requireSellerActor(ctx);
    if (!actor) return;
    try {
      const sp = ctx.request.url.searchParams;
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await service.listSellerReturns(actor, {
        status: sp.get("status"),
        limit: sp.get("limit"),
        offset: sp.get("offset"),
      });
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.get(
    "/api/marketplace/seller/returns/:returnId",
    async (ctx: RouterContext<"/api/marketplace/seller/returns/:returnId">) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = {
          returnRequest: await service.getSellerReturn(actor, ctx.params.returnId),
        };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/seller/returns/:returnId/approve",
    async (
      ctx: RouterContext<"/api/marketplace/seller/returns/:returnId/approve">,
    ) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const body = await readJsonBody(ctx);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = {
          returnRequest: await service.approveReturn(actor, ctx.params.returnId, body),
        };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/seller/returns/:returnId/reject",
    async (
      ctx: RouterContext<"/api/marketplace/seller/returns/:returnId/reject">,
    ) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const body = await readJsonBody(ctx);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = {
          returnRequest: await service.rejectReturn(actor, ctx.params.returnId, body),
        };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/seller/returns/:returnId/mark-received",
    async (
      ctx: RouterContext<"/api/marketplace/seller/returns/:returnId/mark-received">,
    ) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = {
          returnRequest: await service.markReceived(actor, ctx.params.returnId),
        };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const marketplaceSellerReturnRequestRoutes =
  createMarketplaceSellerReturnRequestRoutes();
