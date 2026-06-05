import type { MarketplaceCartResponse } from "../services/marketplaceCartService.ts";

export const BUY_AGAIN_WARNING_CODES = [
  "LISTING_UNAVAILABLE",
  "ITEM_NOT_REORDERABLE",
  "QUANTITY_CAPPED",
  "PRICE_CHANGED",
  "LISTING_NOT_FOUND",
] as const;

export type BuyAgainWarningCode = typeof BUY_AGAIN_WARNING_CODES[number];

export type BuyAgainWarning = {
  code: BuyAgainWarningCode;
  listingId: string;
  message: string;
  requestedQuantity?: number;
  addedQuantity?: number;
  oldUnitPriceAmount?: number | null;
  newUnitPriceAmount?: number | null;
};

export type BuyAgainAddedItem = {
  listingId: string;
  quantity: number;
};

export type BuyAgainResponse = {
  cart: MarketplaceCartResponse["cart"];
  addedItems: BuyAgainAddedItem[];
  warnings: BuyAgainWarning[];
};

/** Same eligibility rules as reviews — blocks prescription-like marketplace items. */
export function isItemReorderableFromMetadata(
  metadata: Record<string, unknown>,
): boolean {
  const explicit = metadata.reorderable ?? metadata.isReorderable;
  if (explicit === false) return false;
  if (explicit === true) return true;

  const regulatory = String(
    metadata.regulatoryType ?? metadata.regulatory_type ?? "",
  ).toLowerCase();
  if (
    regulatory.includes("prescription") ||
    metadata.isPrescription === true ||
    metadata.prescriptionRequired === true
  ) {
    return false;
  }

  const displayMode = String(
    metadata.marketplaceDisplayMode ?? metadata.marketplace_display_mode ?? "",
  ).toLowerCase();
  if (displayMode === "reference_only") return false;

  const marketplaceEligible = metadata.isMarketplaceEligible ??
    metadata.is_marketplace_eligible;
  if (marketplaceEligible === false) return false;

  return true;
}

export function isListingPubliclyUnavailable(
  publicAvailability?: string,
): boolean {
  return publicAvailability === "out_of_stock" ||
    publicAvailability === "discontinued";
}
