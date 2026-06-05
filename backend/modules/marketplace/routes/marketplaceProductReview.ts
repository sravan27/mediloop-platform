/**
 * PR-14 — Buyer marketplace product review routes.
 */

import { Context, Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  MarketplaceProductReviewError,
  marketplaceProductReviewService,
  MarketplaceProductReviewService,
} from "../services/marketplaceProductReviewService.ts";
import { MarketplaceProfileNotActiveError } from "../services/marketplaceCustomerProfileService.ts";

function requireUserId(ctx: Context): string | null {
  return ctx.state.user?.id ?? null;
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof MarketplaceProductReviewError) {
    const status = err.code === "ORDER_NOT_FOUND" || err.code === "REVIEW_NOT_FOUND"
      ? 404
      : err.code === "REVIEW_NOT_ELIGIBLE" ||
          err.code === "DUPLICATE_REVIEW" ||
          err.code === "ITEM_NOT_REVIEWABLE" ||
          err.code === "REVIEW_NOT_VOTABLE" ||
          err.code === "REVIEW_NOT_EDITABLE"
      ? 409
      : err.code === "invalid_id" ||
          err.code === "INVALID_RATING" ||
          err.code === "INVALID_REVIEW_FIELD" ||
          err.code === "INVALID_VOTE_TYPE"
      ? 400
      : 400;

    ctx.response.status = status;
    ctx.response.type = "json";
    ctx.response.body = {
      error: err.message,
      code: err.code,
      details: err.details,
    };
    return;
  }

  if (err instanceof MarketplaceProfileNotActiveError) {
    ctx.response.status = 403;
    ctx.response.type = "json";
    ctx.response.body = { error: "Marketplace account is not active", status: err.status };
    return;
  }

  console.error("[marketplaceProductReviewRoutes] unexpected error:", err);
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

export function createMarketplaceProductReviewRoutes(
  service: MarketplaceProductReviewService = marketplaceProductReviewService(),
): Router {
  const router = new Router();

  router.post(
    "/api/marketplace/orders/:orderId/items/:orderItemId/reviews",
    async (ctx: RouterContext<string>) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        const body = await readJsonBody(ctx);
        ctx.response.status = 201;
        ctx.response.type = "json";
        ctx.response.body = await service.createReview(
          userId,
          ctx.params.orderId,
          ctx.params.orderItemId,
          body,
        );
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.get(
    "/api/marketplace/orders/:orderId/items/:orderItemId/review-eligibility",
    async (ctx: RouterContext<string>) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.getReviewEligibility(
          userId,
          ctx.params.orderId,
          ctx.params.orderItemId,
        );
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.get("/api/marketplace/reviews/mine", async (ctx: Context) => {
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      const sp = ctx.request.url.searchParams;
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await service.listMyReviews(userId, {
        limit: sp.get("limit"),
        offset: sp.get("offset"),
      });
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.patch(
    "/api/marketplace/reviews/:reviewId",
    async (ctx: RouterContext<"/api/marketplace/reviews/:reviewId">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        const body = await readJsonBody(ctx);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.updateReview(
          userId,
          ctx.params.reviewId,
          body,
        );
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.delete(
    "/api/marketplace/reviews/:reviewId",
    async (ctx: RouterContext<"/api/marketplace/reviews/:reviewId">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.hideReview(userId, ctx.params.reviewId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/reviews/:reviewId/vote",
    async (ctx: RouterContext<"/api/marketplace/reviews/:reviewId/vote">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        const body = await readJsonBody(ctx);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.upsertVote(
          userId,
          ctx.params.reviewId,
          body,
        );
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.delete(
    "/api/marketplace/reviews/:reviewId/vote",
    async (ctx: RouterContext<"/api/marketplace/reviews/:reviewId/vote">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.removeVote(userId, ctx.params.reviewId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const marketplaceProductReviewRoutes = createMarketplaceProductReviewRoutes();
