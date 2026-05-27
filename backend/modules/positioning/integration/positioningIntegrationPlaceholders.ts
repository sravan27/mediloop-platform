/**
 * Discovery positioning integration — disabled by default.
 *
 * Set MEDILOOP_POSITIONING_ENGINE_ENABLED=true in dev to experiment on a single surface.
 */

import type {
  PositioningEntityInput,
  PositioningScoreExplanation,
  PositioningSearchContext,
} from "../types/positioning.ts";
import {
  isPositioningApplyPharmacySearch,
  isPositioningShadowMode,
} from "../config/positioningFlags.ts";
import {
  computePositioningScore,
  rankEntitiesByPositioningScore,
} from "../services/positioningScoreService.ts";

export type PositioningDiscoverySurface =
  | "public_pharmacy_search"
  | "public_supplier_directory"
  | "marketplace_products"
  | "pharmacy_supplier_ordering"
  | "find_pharmacy_dashboard"
  | "find_supplier_dashboard";

export interface PositioningSurfaceConfig {
  surface: PositioningDiscoverySurface;
  /** When engine enabled globally, allow scoring on this surface. */
  allowedWhenEnabled: boolean;
}

export const POSITIONING_SURFACE_CONFIG: PositioningSurfaceConfig[] = [
  { surface: "public_pharmacy_search", allowedWhenEnabled: false },
  { surface: "public_supplier_directory", allowedWhenEnabled: false },
  { surface: "marketplace_products", allowedWhenEnabled: true },
  { surface: "pharmacy_supplier_ordering", allowedWhenEnabled: false },
  { surface: "find_pharmacy_dashboard", allowedWhenEnabled: true },
  { surface: "find_supplier_dashboard", allowedWhenEnabled: false },
];

export function isPositioningEngineEnabled(): boolean {
  const raw = (Deno.env.get("MEDILOOP_POSITIONING_ENGINE_ENABLED") ?? "false")
    .trim()
    .toLowerCase();
  return raw === "true" || raw === "1";
}

export function isPositioningEnabledForSurface(surface: PositioningDiscoverySurface): boolean {
  if (!isPositioningEngineEnabled()) return false;
  const cfg = POSITIONING_SURFACE_CONFIG.find((c) => c.surface === surface);
  return cfg?.allowedWhenEnabled === true;
}

/**
 * When disabled, returns entities unchanged with null positioning (callers keep legacy sort).
 */
export function maybeRankDiscoveryResults<T extends PositioningEntityInput>(
  surface: PositioningDiscoverySurface,
  entities: T[],
  context: PositioningSearchContext = {},
): Array<
  T & {
    positioning: PositioningScoreExplanation | null;
  }
> {
  if (!isPositioningEnabledForSurface(surface)) {
    return entities.map((e) => ({ ...e, positioning: null }));
  }
  return rankEntitiesByPositioningScore(entities, context) as Array<
    T & { positioning: PositioningScoreExplanation }
  >;
}

export function maybeScoreEntity(
  surface: PositioningDiscoverySurface,
  entity: PositioningEntityInput,
  context: PositioningSearchContext = {},
): PositioningScoreExplanation | null {
  if (!isPositioningEnabledForSurface(surface)) return null;
  return computePositioningScore(entity, context);
}
