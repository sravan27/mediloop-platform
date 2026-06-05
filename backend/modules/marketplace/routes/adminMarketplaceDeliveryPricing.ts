/**
 * PR-13 — Superadmin marketplace delivery pricing rule routes.
 */

import { Context, Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  AdminDeliveryPricingError,
  adminMarketplaceDeliveryPricingService,
  AdminMarketplaceDeliveryPricingService,
} from "../services/adminMarketplaceDeliveryPricingService.ts";

type JwtUser = { id?: string; role?: string };

function requireSuperadmin(ctx: Context): JwtUser | null {
  const user = ctx.state.user as JwtUser | undefined;
  const role = (user?.role || "").toLowerCase();
  if (!user?.id || role !== "superadmin") {
    ctx.response.status = 403;
    ctx.response.type = "json";
    ctx.response.body = {
      error: "Forbidden",
      message: "Only superadmin may access this resource",
    };
    return null;
  }
  return user;
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof AdminDeliveryPricingError) {
    ctx.response.status = err.code === "RULE_NOT_FOUND" ? 404 : 400;
    ctx.response.type = "json";
    ctx.response.body = {
      error: err.message,
      code: err.code,
      details: err.details,
    };
    return;
  }
  console.error("[adminMarketplaceDeliveryPricingRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

async function readJsonBody(ctx: Context): Promise<Record<string, unknown>> {
  try {
    return await ctx.request.body({ type: "json" }).value as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function createAdminMarketplaceDeliveryPricingRoutes(
  service: AdminMarketplaceDeliveryPricingService =
    adminMarketplaceDeliveryPricingService(),
): Router {
  const router = new Router();

  router.get("/api/admin/marketplace/delivery-pricing-rules", async (ctx: Context) => {
    if (!requireSuperadmin(ctx)) return;
    try {
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await service.listRules();
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.post("/api/admin/marketplace/delivery-pricing-rules", async (ctx: Context) => {
    if (!requireSuperadmin(ctx)) return;
    try {
      const body = await readJsonBody(ctx);
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = await service.createRule(body);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.patch(
    "/api/admin/marketplace/delivery-pricing-rules/:ruleId",
    async (
      ctx: RouterContext<"/api/admin/marketplace/delivery-pricing-rules/:ruleId">,
    ) => {
      if (!requireSuperadmin(ctx)) return;
      try {
        const body = await readJsonBody(ctx);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.updateRule(ctx.params.ruleId, body);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.delete(
    "/api/admin/marketplace/delivery-pricing-rules/:ruleId",
    async (
      ctx: RouterContext<"/api/admin/marketplace/delivery-pricing-rules/:ruleId">,
    ) => {
      if (!requireSuperadmin(ctx)) return;
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.deleteRule(ctx.params.ruleId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const adminMarketplaceDeliveryPricingRoutes =
  createAdminMarketplaceDeliveryPricingRoutes();
