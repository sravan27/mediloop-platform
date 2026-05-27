import { Context, Router } from "oak";
import { boostProductService } from "../services/boostProductService.ts";
import type { UpdateBoostProductInput } from "../types/boostProduct.ts";
import { VisibilityServiceError } from "../services/errors.ts";

type JwtUser = { id?: string; role?: string };

const publicRouter = new Router();
const superadminRouter = new Router();

function routeParams(ctx: Context): Record<string, string> {
  return (ctx as unknown as { params: Record<string, string> }).params ?? {};
}

function requireSuperadmin(ctx: Context): JwtUser | null {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id || (user.role || "").toLowerCase() !== "superadmin") {
    ctx.response.status = 403;
    ctx.response.body = {
      error: "Forbidden",
      message: "Only superadmin may access this resource",
    };
    return null;
  }
  return user;
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof VisibilityServiceError) {
    ctx.response.status = err.status;
    ctx.response.body = { error: err.message, code: err.code, details: err.details };
    return;
  }
  console.error("[boost-products]", err);
  ctx.response.status = 500;
  ctx.response.body = { error: "Internal Server Error", code: "internal_error" };
}

function serializeProduct(p: Awaited<ReturnType<typeof boostProductService.listPublic>>[0]) {
  return {
    id: p.id,
    key: p.key,
    name: p.name,
    description: p.description,
    ownerType: p.ownerType,
    targetEntityType: p.targetEntityType,
    campaignType: p.campaignType,
    visibilityTemplateKey: p.visibilityTemplateKey,
    label: p.label,
    priceCents: p.priceCents,
    currency: p.currency,
    billingPeriod: p.billingPeriod,
    durationDays: p.durationDays,
    maxImpressions: p.maxImpressions,
    maxClicks: p.maxClicks,
    boostWeight: p.boostWeight,
    isActive: p.isActive,
    metadata: p.metadata,
  };
}

publicRouter.get("/api/boost-products", async (ctx) => {
  try {
    const sp = ctx.request.url.searchParams;
    const ownerType = sp.get("ownerType")?.trim() || undefined;
    const targetEntityType = sp.get("targetEntityType")?.trim() || undefined;
    const items = await boostProductService.listPublic({ ownerType, targetEntityType });
    ctx.response.body = { items: items.map(serializeProduct) };
  } catch (err) {
    writeError(ctx, err);
  }
});

superadminRouter.get("/api/superadmin/boost-products", async (ctx) => {
  if (!requireSuperadmin(ctx)) return;
  try {
    const items = await boostProductService.listAdmin();
    ctx.response.body = { items: items.map(serializeProduct) };
  } catch (err) {
    writeError(ctx, err);
  }
});

superadminRouter.patch("/api/superadmin/boost-products/:id", async (ctx) => {
  if (!requireSuperadmin(ctx)) return;
  try {
    const id = routeParams(ctx).id;
    const body = await ctx.request.body({ type: "json" }).value as Record<string, unknown>;
    const input: UpdateBoostProductInput = {};
    if (body.name != null) input.name = String(body.name);
    if (body.description != null) input.description = String(body.description);
    if (body.priceCents != null) input.priceCents = Number(body.priceCents);
    if (body.isActive != null) input.isActive = Boolean(body.isActive);
    if (body.boostWeight != null) input.boostWeight = Number(body.boostWeight);
    if (body.metadata != null) input.metadata = body.metadata as Record<string, unknown>;
    const item = await boostProductService.update(id, input);
    ctx.response.body = { item: serializeProduct(item) };
  } catch (err) {
    writeError(ctx, err);
  }
});

export const boostProductPublicRoutes = publicRouter;
export const boostProductSuperadminRoutes = superadminRouter;
