/**
 * PR-16 — Reorder / buy again: revalidate listings and merge into active cart.
 *
 * Marketplace-only: reads `marketplace.orders` and `marketplace.order_items` only.
 * Does not touch pharmacy_orders, prescription fulfilment, refills, or public.orders.
 * A non-marketplace order UUID returns ORDER_NOT_FOUND.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  assertProfileAllowsMarketplaceAuth,
  ensureMarketplaceCustomerRecords,
  getCustomerProfile,
} from "./marketplaceCustomerProfileService.ts";
import { resolvePublicListingById } from "./marketplacePublicListingResolver.ts";
import {
  MAX_CART_LINE_QUANTITY,
  marketplaceCartService,
} from "./marketplaceCartService.ts";
import type { PublicListingSnapshot } from "./marketplacePublicListingResolver.ts";
import {
  type BuyAgainAddedItem,
  type BuyAgainResponse,
  type BuyAgainWarning,
  isItemReorderableFromMetadata,
  isListingPubliclyUnavailable,
} from "../types/buyAgain.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class MarketplaceBuyAgainError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "MarketplaceBuyAgainError";
  }
}

function parseUuid(id: string, field: string): string {
  const trimmed = id.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new MarketplaceBuyAgainError(`${field} must be a UUID.`, "invalid_id");
  }
  return trimmed;
}

async function getProfileIdForUser(userId: string): Promise<string> {
  let profile = await getCustomerProfile(userId);
  if (!profile) {
    const ensured = await ensureMarketplaceCustomerRecords(userId, {
      profileOrigin: "unknown",
      touchLogin: false,
    });
    profile = ensured.profile;
  }
  assertProfileAllowsMarketplaceAuth(profile);
  return profile.id;
}

function resolveAllowedQuantity(
  snapshot: PublicListingSnapshot,
  requested: number,
): number {
  const raw = Math.floor(requested);
  if (!Number.isFinite(raw) || raw < 1) return 0;

  let qty = Math.min(raw, MAX_CART_LINE_QUANTITY);

  if (isListingPubliclyUnavailable(snapshot.publicAvailability)) {
    return 0;
  }

  if (
    snapshot.sellerType === "supplier" &&
    snapshot.maxPurchasableQuantity != null
  ) {
    qty = Math.min(qty, snapshot.maxPurchasableQuantity);
  }

  return qty;
}

type OrderItemRow = {
  listing_id: string;
  quantity: number;
  unit_price_amount: number;
  metadata: Record<string, unknown>;
};

export class MarketplaceBuyAgainService {
  async buyAgain(userId: string, orderId: string): Promise<BuyAgainResponse> {
    const oid = parseUuid(orderId, "orderId");
    const profileId = await getProfileIdForUser(userId);

    const orderResult = await postgresService.query(
      `SELECT id::text, status
       FROM marketplace.orders
       WHERE id = $1::uuid AND customer_profile_id = $2::uuid AND buyer_user_id = $3::uuid
       LIMIT 1`,
      [oid, profileId, userId],
    );

    if (!orderResult.rows.length) {
      throw new MarketplaceBuyAgainError("Order not found.", "ORDER_NOT_FOUND");
    }

    const status = String((orderResult.rows[0] as Record<string, unknown>).status);
    if (status !== "paid") {
      throw new MarketplaceBuyAgainError(
        "Only paid orders can be reordered.",
        "ORDER_NOT_REORDERABLE",
        { orderStatus: status },
      );
    }

    const itemsResult = await postgresService.query(
      `SELECT listing_id::text, quantity, unit_price_amount, metadata
       FROM marketplace.order_items
       WHERE order_id = $1::uuid
       ORDER BY created_at ASC`,
      [oid],
    );

    const warnings: BuyAgainWarning[] = [];
    const addedItems: BuyAgainAddedItem[] = [];

    for (const row of itemsResult.rows) {
      const item = row as Record<string, unknown>;
      const listingId = String(item.listing_id);
      const requestedQuantity = Number(item.quantity);
      const oldUnitPriceAmount = Number(item.unit_price_amount);
      const metadata = (item.metadata ?? {}) as Record<string, unknown>;

      if (!isItemReorderableFromMetadata(metadata)) {
        warnings.push({
          code: "ITEM_NOT_REORDERABLE",
          listingId,
          message: "This product cannot be reordered on the marketplace.",
          requestedQuantity,
        });
        continue;
      }

      const snapshot = await resolvePublicListingById(listingId);
      if (!snapshot) {
        warnings.push({
          code: "LISTING_NOT_FOUND",
          listingId,
          message: "Listing is no longer available.",
          requestedQuantity,
        });
        continue;
      }

      if (isListingPubliclyUnavailable(snapshot.publicAvailability)) {
        warnings.push({
          code: "LISTING_UNAVAILABLE",
          listingId,
          message: "Listing is currently unavailable.",
          requestedQuantity,
        });
        continue;
      }

      const addedQuantity = resolveAllowedQuantity(snapshot, requestedQuantity);
      if (addedQuantity === 0) {
        warnings.push({
          code: "LISTING_UNAVAILABLE",
          listingId,
          message: "Listing is out of stock or unavailable.",
          requestedQuantity,
          addedQuantity: 0,
        });
        continue;
      }

      if (addedQuantity < requestedQuantity) {
        warnings.push({
          code: "QUANTITY_CAPPED",
          listingId,
          message: "Quantity reduced to match available stock.",
          requestedQuantity,
          addedQuantity,
        });
      }

      const newUnitPriceAmount = snapshot.unitPriceAmount;
      if (
        newUnitPriceAmount != null &&
        oldUnitPriceAmount !== newUnitPriceAmount
      ) {
        warnings.push({
          code: "PRICE_CHANGED",
          listingId,
          message: "Price has changed since your previous order.",
          oldUnitPriceAmount,
          newUnitPriceAmount,
        });
      }

      await marketplaceCartService.addItem(userId, listingId, addedQuantity);
      addedItems.push({ listingId, quantity: addedQuantity });
    }

    const cartResponse = await marketplaceCartService.getOrCreateCart(userId);

    return {
      cart: cartResponse.cart,
      addedItems,
      warnings,
    };
  }
}

let cached: MarketplaceBuyAgainService | null = null;

export function marketplaceBuyAgainService(): MarketplaceBuyAgainService {
  if (!cached) cached = new MarketplaceBuyAgainService();
  return cached;
}

export function _resetMarketplaceBuyAgainServiceForTests(): void {
  cached = null;
}
