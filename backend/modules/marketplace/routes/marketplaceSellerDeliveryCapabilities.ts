/**
 * PR-13 — Seller delivery capability routes.
 */

import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { buildMarketplaceSellerActor } from "./buildMarketplaceSellerActor.ts";
import {
  marketplaceSellerDeliveryCapabilitiesService,
  MarketplaceSellerDeliveryCapabilitiesService,
} from "../services/marketplaceSellerDeliveryCapabilitiesService.ts";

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
  console.error("[marketplaceSellerDeliveryCapabilitiesRoutes] unexpected error:", err);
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

export function createMarketplaceSellerDeliveryCapabilitiesRoutes(
  service: MarketplaceSellerDeliveryCapabilitiesService =
    marketplaceSellerDeliveryCapabilitiesService(),
): Router {
  const router = new Router();

  router.get("/api/marketplace/seller/delivery-capabilities", async (ctx: Context) => {
    const actor = await requireSellerActor(ctx);
    if (!actor) return;
    try {
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = {
        capabilities: await service.getCapabilities(actor),
      };
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.patch("/api/marketplace/seller/delivery-capabilities", async (ctx: Context) => {
    const actor = await requireSellerActor(ctx);
    if (!actor) return;
    try {
      const body = await readJsonBody(ctx);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = {
        capabilities: await service.updateCapabilities(actor, body),
      };
    } catch (err) {
      writeError(ctx, err);
    }
  });

  return router;
}

export const marketplaceSellerDeliveryCapabilitiesRoutes =
  createMarketplaceSellerDeliveryCapabilitiesRoutes();
