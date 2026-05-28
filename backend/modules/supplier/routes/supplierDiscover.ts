/**
 * Pharmacy-facing supplier discovery (finder foundation).
 */

import { Context, Router } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import { canExposePositioningDebug } from "../../positioning/config/positioningFlags.ts";
import { supplierDiscoverService } from "../services/supplierDiscoverService.ts";
import type { SupplierDiscoverFilters } from "../types/supplierDiscover.ts";

const PHARMACY_ROLES = ["pharmacist", "pharmacy_owner", "superadmin"];
const router = new Router();
const pharmacyGuard = requireRole(PHARMACY_ROLES);

function parseFilters(
  source: URLSearchParams | Record<string, unknown>,
): SupplierDiscoverFilters {
  const get = (key: string): string | undefined => {
    if (source instanceof URLSearchParams) {
      const v = source.get(key);
      return v?.trim() || undefined;
    }
    const raw = source[key];
    return typeof raw === "string" && raw.trim() ? raw.trim() : undefined;
  };

  const bool = (key: string): boolean | undefined => {
    const v = get(key);
    if (v === undefined) return undefined;
    return v === "true" || v === "1";
  };

  return {
    searchQuery: get("searchQuery") ?? get("q"),
    category: get("category"),
    country: get("country"),
    featuredOnly: bool("featuredOnly"),
    marketplaceEnabled: bool("marketplaceEnabled"),
    expressDelivery: bool("expressDelivery"),
    otcOnly: bool("otcOnly"),
  };
}

async function handleDiscover(
  ctx: Context,
  filters: SupplierDiscoverFilters,
): Promise<void> {
  const user = (ctx.state as { user?: { role?: string } }).user;
  const debugParam = ctx.request.url.searchParams.get("debugPositioning") ===
    "true";
  const allowDebug = canExposePositioningDebug({
    debugQueryParam: debugParam,
    userRole: user?.role ?? null,
  });

  const result = await supplierDiscoverService.discover(filters, { allowDebug });
  ctx.response.type = "json";
  ctx.response.body = result;
}

/** GET /api/suppliers/discover */
router.get(
  "/api/suppliers/discover",
  pharmacyGuard,
  async (ctx) => {
    try {
      await handleDiscover(ctx, parseFilters(ctx.request.url.searchParams));
    } catch (err) {
      console.error("[GET /api/suppliers/discover]", err);
      ctx.response.status = 500;
      ctx.response.type = "json";
      ctx.response.body = {
        error: "Failed to load suppliers",
        code: "supplier_discover_failed",
      };
    }
  },
);

/** POST /api/suppliers/discover/search */
router.post(
  "/api/suppliers/discover/search",
  pharmacyGuard,
  async (ctx) => {
    ctx.response.type = "json";
    try {
      const body = await ctx.request.body({ type: "json" }).value as Record<
        string,
        unknown
      >;
      await handleDiscover(ctx, parseFilters(body));
    } catch (err) {
      console.error("[POST /api/suppliers/discover/search]", err);
      ctx.response.status = 500;
      ctx.response.body = {
        error: "Failed to search suppliers",
        code: "supplier_discover_failed",
      };
    }
  },
);

export const supplierDiscoverRoutes = router;
