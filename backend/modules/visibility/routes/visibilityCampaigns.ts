import { Context, Router } from "oak";
import { visibilityCampaignService } from "../services/visibilityCampaignService.ts";
import type {
  CreateVisibilityCampaignInput,
  UpdateVisibilityCampaignInput,
  VisibilityCampaignLabel,
  VisibilityCampaignType,
  VisibilityOwnerType,
  VisibilityTargetEntityType,
} from "../types/visibilityCampaign.ts";
import { VisibilityServiceError } from "../services/errors.ts";

type JwtUser = { id?: string; role?: string };

const router = new Router();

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
  console.error("[visibility-campaigns]", err);
  ctx.response.status = 500;
  ctx.response.body = { error: "Internal Server Error", code: "internal_error" };
}

async function parseCreateBody(
  ctx: Context,
): Promise<CreateVisibilityCampaignInput | null> {
  try {
    const body = await ctx.request.body({ type: "json" }).value as Record<string, unknown>;
    if (!body.name || !body.ownerType || !body.campaignType || !body.targetEntityType ||
      !body.startAt || !body.endAt || !body.label) {
      return null;
    }
    return {
      name: String(body.name),
      description: body.description != null ? String(body.description) : null,
      ownerTenantId: body.ownerTenantId != null ? String(body.ownerTenantId) : null,
      ownerUserId: body.ownerUserId != null ? String(body.ownerUserId) : null,
      ownerType: body.ownerType as VisibilityOwnerType,
      campaignType: body.campaignType as VisibilityCampaignType,
      targetEntityType: body.targetEntityType as VisibilityTargetEntityType,
      targetEntityId: body.targetEntityId != null ? String(body.targetEntityId) : null,
      geographyJson: body.geographyJson as Record<string, unknown> | null,
      categories: Array.isArray(body.categories) ? body.categories.map(String) : null,
      startAt: String(body.startAt),
      endAt: String(body.endAt),
      status: body.status as CreateVisibilityCampaignInput["status"],
      label: body.label as VisibilityCampaignLabel,
      boostWeight: body.boostWeight != null ? Number(body.boostWeight) : undefined,
      maxImpressions: body.maxImpressions != null ? Number(body.maxImpressions) : null,
      maxClicks: body.maxClicks != null ? Number(body.maxClicks) : null,
      budgetCents: body.budgetCents != null ? Number(body.budgetCents) : null,
      currency: body.currency != null ? String(body.currency) : undefined,
      metadata: (body.metadata ?? {}) as Record<string, unknown>,
    };
  } catch {
    return null;
  }
}

router.get("/api/superadmin/visibility-campaigns", async (ctx) => {
  if (!requireSuperadmin(ctx)) return;
  try {
    ctx.response.body = { items: await visibilityCampaignService.list() };
  } catch (err) {
    writeError(ctx, err);
  }
});

router.post("/api/superadmin/visibility-campaigns", async (ctx) => {
  if (!requireSuperadmin(ctx)) return;
  try {
    const input = await parseCreateBody(ctx);
    if (!input) {
      ctx.response.status = 400;
      ctx.response.body = { error: "Invalid request body", code: "invalid_body" };
      return;
    }
    const item = await visibilityCampaignService.create(input);
    ctx.response.status = 201;
    ctx.response.body = { item };
  } catch (err) {
    writeError(ctx, err);
  }
});

router.patch("/api/superadmin/visibility-campaigns/:id", async (ctx) => {
  if (!requireSuperadmin(ctx)) return;
  try {
    const id = routeParams(ctx).id;
    const body = await ctx.request.body({ type: "json" }).value as Record<string, unknown>;
    const input: UpdateVisibilityCampaignInput = {};
    if (body.name != null) input.name = String(body.name);
    if (body.description !== undefined) {
      input.description = body.description != null ? String(body.description) : null;
    }
    if (body.startAt != null) input.startAt = String(body.startAt);
    if (body.endAt != null) input.endAt = String(body.endAt);
    if (body.status != null) input.status = body.status as UpdateVisibilityCampaignInput["status"];
    if (body.label != null) input.label = body.label as VisibilityCampaignLabel;
    if (body.boostWeight != null) input.boostWeight = Number(body.boostWeight);
    if (body.metadata != null) input.metadata = body.metadata as Record<string, unknown>;
    const item = await visibilityCampaignService.update(id, input);
    ctx.response.body = { item };
  } catch (err) {
    writeError(ctx, err);
  }
});

router.post("/api/superadmin/visibility-campaigns/:id/activate", async (ctx) => {
  if (!requireSuperadmin(ctx)) return;
  try {
    const id = routeParams(ctx).id;
    ctx.response.body = { item: await visibilityCampaignService.activate(id) };
  } catch (err) {
    writeError(ctx, err);
  }
});

router.post("/api/superadmin/visibility-campaigns/:id/pause", async (ctx) => {
  if (!requireSuperadmin(ctx)) return;
  try {
    const id = routeParams(ctx).id;
    ctx.response.body = { item: await visibilityCampaignService.pause(id) };
  } catch (err) {
    writeError(ctx, err);
  }
});

export const visibilityCampaignSuperadminRoutes = router;
