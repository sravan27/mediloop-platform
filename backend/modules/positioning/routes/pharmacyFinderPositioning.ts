import { Context, Router } from "oak";
import { enhancedJwtService } from "../../auth/services/enhancedJwtService.ts";
import { canExposePositioningDebug } from "../config/positioningFlags.ts";
import { processPharmacyFinderPositioning } from "../services/pharmacyFinderPositioningService.ts";
import type {
  PharmacyFinderInputItem,
  PharmacyFinderPositioningRequest,
} from "../types/pharmacyFinderPositioning.ts";

export const pharmacyFinderPositioningRouter = new Router();

async function optionalUser(
  ctx: Context,
): Promise<{ role?: string } | null> {
  const authHeader = ctx.request.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  try {
    const token = authHeader.substring(7);
    const result = await enhancedJwtService.verifyToken(token);
    if (!result.valid || !result.payload) return null;
    return { role: result.payload.role as string | undefined };
  } catch {
    return null;
  }
}

function parseRequest(body: Record<string, unknown>): PharmacyFinderPositioningRequest | null {
  if (!Array.isArray(body.pharmacies)) return null;
  const pharmacies: PharmacyFinderInputItem[] = [];
  for (const raw of body.pharmacies) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    if (!row.id || !row.name) continue;
    const source = row.source === "overpass" ? "overpass" : "database";
    pharmacies.push({
      id: String(row.id),
      name: String(row.name),
      source,
      tenantId: row.tenantId != null ? String(row.tenantId) : null,
      distanceKm: row.distanceKm != null ? Number(row.distanceKm) : null,
      address: row.address != null ? String(row.address) : null,
      city: row.city != null ? String(row.city) : null,
      hasPhone: Boolean(row.hasPhone),
      hasHours: Boolean(row.hasHours),
      isActive: row.isActive !== false,
    });
  }
  return {
    pharmacies,
    searchQuery: typeof body.searchQuery === "string" ? body.searchQuery : undefined,
    countryCode: typeof body.countryCode === "string" ? body.countryCode : undefined,
    anchorLat: body.anchorLat != null ? Number(body.anchorLat) : undefined,
    anchorLng: body.anchorLng != null ? Number(body.anchorLng) : undefined,
    maxDistanceKm: body.maxDistanceKm != null ? Number(body.maxDistanceKm) : undefined,
  };
}

/** POST /api/pharmacy-finder/position — shadow/apply positioning for pharmacy finder lists. */
pharmacyFinderPositioningRouter.post(
  "/api/pharmacy-finder/position",
  async (ctx) => {
    ctx.response.type = "json";
    try {
      const body = await ctx.request.body({ type: "json" }).value as Record<
        string,
        unknown
      >;
      const req = parseRequest(body);
      if (!req) {
        ctx.response.status = 400;
        ctx.response.body = { error: "Invalid request body", code: "invalid_body" };
        return;
      }

      const user = await optionalUser(ctx);
      const debugParam = ctx.request.url.searchParams.get("debugPositioning") ===
        "true";
      const allowDebug = canExposePositioningDebug({
        debugQueryParam: debugParam,
        userRole: user?.role ?? null,
      });

      const result = await processPharmacyFinderPositioning(req, { allowDebug });
      ctx.response.body = result;
    } catch (err) {
      console.error("[POST /api/pharmacy-finder/position]", err);
      ctx.response.status = 500;
      ctx.response.body = {
        error: "Failed to compute pharmacy positioning",
        code: "positioning_failed",
      };
    }
  },
);
