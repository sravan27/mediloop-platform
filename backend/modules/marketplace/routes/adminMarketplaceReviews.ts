/**
 * PR-14 — Superadmin marketplace review moderation routes.
 */

import { Context, Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  AdminMarketplaceReviewError,
  adminMarketplaceReviewService,
  AdminMarketplaceReviewService,
} from "../services/adminMarketplaceReviewService.ts";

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
  if (err instanceof AdminMarketplaceReviewError) {
    ctx.response.status = err.code === "REVIEW_NOT_FOUND" ? 404 : 400;
    ctx.response.type = "json";
    ctx.response.body = { error: err.message, code: err.code };
    return;
  }
  console.error("[adminMarketplaceReviews] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

export function createAdminMarketplaceReviewRoutes(
  service: AdminMarketplaceReviewService = adminMarketplaceReviewService(),
): Router {
  const router = new Router();

  router.get("/api/admin/marketplace/reviews", async (ctx: Context) => {
    if (!requireSuperadmin(ctx)) return;
    try {
      const sp = ctx.request.url.searchParams;
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await service.listReviews({
        status: sp.get("status"),
        limit: sp.get("limit"),
        offset: sp.get("offset"),
      });
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.post(
    "/api/admin/marketplace/reviews/:reviewId/publish",
    async (ctx: RouterContext<"/api/admin/marketplace/reviews/:reviewId/publish">) => {
      if (!requireSuperadmin(ctx)) return;
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.publish(ctx.params.reviewId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/admin/marketplace/reviews/:reviewId/reject",
    async (ctx: RouterContext<"/api/admin/marketplace/reviews/:reviewId/reject">) => {
      if (!requireSuperadmin(ctx)) return;
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.reject(ctx.params.reviewId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/admin/marketplace/reviews/:reviewId/hide",
    async (ctx: RouterContext<"/api/admin/marketplace/reviews/:reviewId/hide">) => {
      if (!requireSuperadmin(ctx)) return;
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.hide(ctx.params.reviewId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const adminMarketplaceReviewRoutes = createAdminMarketplaceReviewRoutes();
