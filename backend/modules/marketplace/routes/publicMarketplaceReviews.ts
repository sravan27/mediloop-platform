/**
 * PR-14 — Public marketplace review routes (published only, no PII).
 */

import { Context, Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  PublicMarketplaceReviewError,
  publicMarketplaceReviewService,
  PublicMarketplaceReviewService,
} from "../services/publicMarketplaceReviewService.ts";

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof PublicMarketplaceReviewError) {
    ctx.response.status = err.code === "invalid_id" ? 400 : 400;
    ctx.response.type = "json";
    ctx.response.body = { error: err.message, code: err.code };
    return;
  }
  console.error("[publicMarketplaceReviews] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

export function createPublicMarketplaceReviewRoutes(
  service: PublicMarketplaceReviewService = publicMarketplaceReviewService(),
): Router {
  const router = new Router();

  router.get(
    "/api/public/marketplace/listings/:listingId/reviews",
    async (ctx: RouterContext<"/api/public/marketplace/listings/:listingId/reviews">) => {
      try {
        const sp = ctx.request.url.searchParams;
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.listPublishedReviews(ctx.params.listingId, {
          limit: sp.get("limit"),
          offset: sp.get("offset"),
        });
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.get(
    "/api/public/marketplace/listings/:listingId/rating-summary",
    async (ctx: RouterContext<
      "/api/public/marketplace/listings/:listingId/rating-summary"
    >) => {
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.getRatingSummary(ctx.params.listingId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const publicMarketplaceReviewRoutes = createPublicMarketplaceReviewRoutes();
