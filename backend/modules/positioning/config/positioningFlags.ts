function envFlag(name: string, defaultValue = false): boolean {
  const raw = (Deno.env.get(name) ?? (defaultValue ? "true" : "false")).trim()
    .toLowerCase();
  return raw === "true" || raw === "1";
}

/** Compute scores alongside legacy sort; do not reorder unless apply flag is set. */
export function isPositioningShadowMode(): boolean {
  return envFlag("MEDILOOP_POSITIONING_SHADOW_MODE", false);
}

/** Use positioning finalScore for pharmacy finder ordering (registered pharmacies block). */
export function isPositioningApplyPharmacySearch(): boolean {
  return envFlag("MEDILOOP_POSITIONING_APPLY_PHARMACY_SEARCH", false);
}

/** Compute supplier scores alongside legacy sort; do not reorder unless apply flag is set. */
export function isSupplierPositioningShadowMode(): boolean {
  return envFlag("MEDILOOP_SUPPLIER_POSITIONING_SHADOW_MODE", false);
}

/** Use positioning finalScore for supplier finder ordering. */
export function isSupplierPositioningApply(): boolean {
  return envFlag("MEDILOOP_SUPPLIER_POSITIONING_APPLY", false);
}

/** @deprecated Use shadow + apply flags. Kept for backward compatibility. */
export function isPositioningEngineEnabled(): boolean {
  return envFlag("MEDILOOP_POSITIONING_ENGINE_ENABLED", false);
}

export function isDevelopmentEnvironment(): boolean {
  const env = (Deno.env.get("DENO_ENV") ?? Deno.env.get("NODE_ENV") ?? "")
    .trim()
    .toLowerCase();
  return env === "development" || env === "dev" || env === "test";
}

export function canExposePositioningDebug(options: {
  debugQueryParam?: boolean;
  userRole?: string | null;
}): boolean {
  if (
    !isPositioningShadowMode() &&
    !isPositioningApplyPharmacySearch() &&
    !isSupplierPositioningShadowMode() &&
    !isSupplierPositioningApply()
  ) {
    return false;
  }
  if (isDevelopmentEnvironment()) return true;
  const role = (options.userRole ?? "").toLowerCase();
  if (role === "superadmin" && options.debugQueryParam === true) return true;
  return false;
}
