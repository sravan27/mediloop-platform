/**
 * Derives medication_catalog marketplace profile fields from regulatory input.
 * Single source of truth for is_otc / is_parapharmacy / is_marketplace_eligible.
 */

export const MARKETPLACE_BLOCK_REASONS = [
  "prescription_required",
  "secured_prescription",
  "controlled_substance",
] as const;

export type MarketplaceBlockReason =
  (typeof MARKETPLACE_BLOCK_REASONS)[number];

export interface CatalogRegulatoryInput {
  prescriptionRequired: boolean;
  requiresSecureFlow: boolean;
  isControlled: boolean;
  /** Explicit import hint (metadata productClass or adapter). */
  isParapharmacy?: boolean;
  isOtc?: boolean;
}

export interface CatalogMarketplaceProfile {
  isOtc: boolean;
  isParapharmacy: boolean;
  isMarketplaceEligible: boolean;
  marketplaceBlockReason: MarketplaceBlockReason | null;
}

export function resolveMarketplaceBlockReason(
  input: CatalogRegulatoryInput,
): MarketplaceBlockReason | null {
  if (input.isControlled) return "controlled_substance";
  if (input.requiresSecureFlow) return "secured_prescription";
  if (input.prescriptionRequired) return "prescription_required";
  return null;
}

/**
 * Compute stored profile columns for medication_catalog upsert/backfill.
 */
export function deriveCatalogMarketplaceProfile(
  input: CatalogRegulatoryInput,
): CatalogMarketplaceProfile {
  const blockReason = resolveMarketplaceBlockReason(input);
  if (blockReason) {
    return {
      isOtc: false,
      isParapharmacy: false,
      isMarketplaceEligible: false,
      marketplaceBlockReason: blockReason,
    };
  }

  const isParapharmacy = Boolean(input.isParapharmacy);
  const isOtc = input.isOtc !== undefined
    ? Boolean(input.isOtc)
    : !isParapharmacy;

  const isMarketplaceEligible = isOtc || isParapharmacy;

  return {
    isOtc,
    isParapharmacy,
    isMarketplaceEligible,
    marketplaceBlockReason: null,
  };
}

/** Parse optional product class from import metadata. */
export function productClassFromMetadata(
  metadata: Record<string, unknown> | undefined,
): "otc" | "parapharmacy" | "wellness" | null {
  const raw = metadata?.productClass ?? metadata?.product_class;
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase();
  if (v === "otc") return "otc";
  if (v === "parapharmacy" || v === "para") return "parapharmacy";
  if (v === "wellness") return "wellness";
  return null;
}

export function regulatoryInputFromNormalizedRecord(record: {
  prescriptionRequired?: boolean;
  requiresSecureFlow?: boolean;
  isControlled?: boolean;
  isParapharmacy?: boolean;
  isOtc?: boolean;
  metadata?: Record<string, unknown>;
}): CatalogRegulatoryInput {
  const productClass = productClassFromMetadata(record.metadata);
  return {
    prescriptionRequired: Boolean(record.prescriptionRequired),
    requiresSecureFlow: Boolean(record.requiresSecureFlow),
    isControlled: Boolean(record.isControlled),
    isParapharmacy: record.isParapharmacy ??
      (productClass === "parapharmacy" || productClass === "wellness"),
    isOtc: record.isOtc ?? (productClass === "otc" ? true : undefined),
  };
}
