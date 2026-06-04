import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  assertProfileAllowsMarketplaceAuth,
  ensureMarketplaceCustomerRecords,
  getCustomerProfile,
} from "./marketplaceCustomerProfileService.ts";
import {
  resolvePublicListingById,
  type PublicListingSnapshot,
} from "./marketplacePublicListingResolver.ts";

export const MAX_CART_LINE_QUANTITY = 99;
export const MAX_MERGE_GUEST_ITEMS = 50;

export type MarketplaceCartItemRow = {
  id: string;
  listing_id: string;
  product_id: string | null;
  seller_tenant_id: string | null;
  quantity: number;
  unit_price_amount: number | null;
  currency: string;
  metadata: Record<string, unknown>;
};

export type MarketplaceCartResponse = {
  cart: {
    id: string;
    currency: string;
    updatedAt: string;
    items: Array<{
      id: string;
      listingId: string;
      quantity: number;
      unitPriceAmount: number | null;
      currency: string;
      displayName: string;
      imageUrl: string | null;
      categoryLabel: string | null;
      lineSubtotalEstimate: number | null;
    }>;
    itemCount: number;
    subtotalEstimate: number | null;
    totalsAreEstimate: true;
  };
};

function clampQuantity(qty: number): number {
  const n = Math.floor(qty);
  if (!Number.isFinite(n) || n < 1) return 0;
  return Math.min(n, MAX_CART_LINE_QUANTITY);
}

function metadataDisplayName(metadata: Record<string, unknown>): string {
  const title = metadata.publicTitle;
  return typeof title === "string" && title.trim() ? title : "Marketplace item";
}

function toCartResponse(
  cart: { id: string; currency: string; updated_at: string },
  items: MarketplaceCartItemRow[],
): MarketplaceCartResponse {
  let subtotal: number | null = 0;
  let itemCount = 0;
  let hasAnyPrice = false;

  const mappedItems = items.map((row) => {
    const meta = row.metadata ?? {};
    const unit = row.unit_price_amount;
    const lineSubtotal = unit != null ? unit * row.quantity : null;
    if (lineSubtotal != null) {
      hasAnyPrice = true;
      subtotal = (subtotal ?? 0) + lineSubtotal;
    }
    itemCount += row.quantity;

    return {
      id: row.id,
      listingId: row.listing_id,
      quantity: row.quantity,
      unitPriceAmount: unit,
      currency: row.currency,
      displayName: metadataDisplayName(meta),
      imageUrl: typeof meta.imageUrl === "string" ? meta.imageUrl : null,
      categoryLabel: typeof meta.categoryLabel === "string"
        ? meta.categoryLabel
        : null,
      lineSubtotalEstimate: lineSubtotal,
    };
  });

  return {
    cart: {
      id: cart.id,
      currency: cart.currency,
      updatedAt: cart.updated_at,
      items: mappedItems,
      itemCount,
      subtotalEstimate: hasAnyPrice ? subtotal : null,
      totalsAreEstimate: true,
    },
  };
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

async function getOrCreateActiveCartRow(
  customerProfileId: string,
): Promise<{ id: string; currency: string; updated_at: string }> {
  const existing = await postgresService.query(
    `SELECT id::text, currency, updated_at::text
     FROM marketplace.carts
     WHERE customer_profile_id = $1::uuid AND status = 'active'
     LIMIT 1`,
    [customerProfileId],
  );
  if (existing.rows.length) {
    return existing.rows[0] as { id: string; currency: string; updated_at: string };
  }

  const inserted = await postgresService.query(
    `INSERT INTO marketplace.carts (customer_profile_id)
     VALUES ($1::uuid)
     RETURNING id::text, currency, updated_at::text`,
    [customerProfileId],
  );
  return inserted.rows[0] as { id: string; currency: string; updated_at: string };
}

async function loadCartItems(cartId: string): Promise<MarketplaceCartItemRow[]> {
  const r = await postgresService.query(
    `SELECT id::text, listing_id::text, product_id::text, seller_tenant_id::text,
            quantity, unit_price_amount, currency, metadata
     FROM marketplace.cart_items
     WHERE cart_id = $1::uuid
     ORDER BY updated_at ASC`,
    [cartId],
  );
  return r.rows.map((row) => ({
    id: String((row as Record<string, unknown>).id),
    listing_id: String((row as Record<string, unknown>).listing_id),
    product_id: (row as Record<string, unknown>).product_id == null
      ? null
      : String((row as Record<string, unknown>).product_id),
    seller_tenant_id: (row as Record<string, unknown>).seller_tenant_id == null
      ? null
      : String((row as Record<string, unknown>).seller_tenant_id),
    quantity: Number((row as Record<string, unknown>).quantity),
    unit_price_amount: (row as Record<string, unknown>).unit_price_amount == null
      ? null
      : Number((row as Record<string, unknown>).unit_price_amount),
    currency: String((row as Record<string, unknown>).currency ?? "EUR"),
    metadata: ((row as Record<string, unknown>).metadata ?? {}) as Record<
      string,
      unknown
    >,
  }));
}

async function touchCart(cartId: string): Promise<void> {
  await postgresService.query(
    `UPDATE marketplace.carts SET updated_at = now() WHERE id = $1::uuid`,
    [cartId],
  );
}

function listingMetadata(snapshot: PublicListingSnapshot): Record<string, unknown> {
  return {
    publicTitle: snapshot.metadata.publicTitle,
    imageUrl: snapshot.metadata.imageUrl,
    categoryLabel: snapshot.metadata.categoryLabel,
    sellerType: snapshot.metadata.sellerType,
  };
}

async function upsertCartLineFromListing(
  cartId: string,
  snapshot: PublicListingSnapshot,
  quantity: number,
): Promise<void> {
  const meta = listingMetadata(snapshot);
  await postgresService.query(
    `INSERT INTO marketplace.cart_items
       (cart_id, listing_id, product_id, seller_tenant_id, quantity,
        unit_price_amount, currency, metadata)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8::jsonb)
     ON CONFLICT (cart_id, listing_id)
     DO UPDATE SET
       quantity = LEAST(
         marketplace.cart_items.quantity + EXCLUDED.quantity,
         ${MAX_CART_LINE_QUANTITY}
       ),
       unit_price_amount = EXCLUDED.unit_price_amount,
       currency = EXCLUDED.currency,
       metadata = EXCLUDED.metadata,
       product_id = EXCLUDED.product_id,
       seller_tenant_id = EXCLUDED.seller_tenant_id,
       updated_at = now()`,
    [
      cartId,
      snapshot.listingId,
      snapshot.productId,
      snapshot.sellerTenantId,
      quantity,
      snapshot.unitPriceAmount,
      snapshot.currency,
      JSON.stringify(meta),
    ],
  );
}

export class MarketplaceCartService {
  async getOrCreateCart(userId: string): Promise<MarketplaceCartResponse> {
    const profileId = await getProfileIdForUser(userId);
    const cart = await getOrCreateActiveCartRow(profileId);
    const items = await loadCartItems(cart.id);
    return toCartResponse(cart, items);
  }

  async addItem(
    userId: string,
    listingId: string,
    quantity: number,
  ): Promise<MarketplaceCartResponse> {
    const qty = clampQuantity(quantity);
    if (qty === 0) {
      throw new Error("INVALID_QUANTITY");
    }

    const snapshot = await resolvePublicListingById(listingId);
    if (!snapshot) {
      throw new Error("LISTING_NOT_AVAILABLE");
    }

    const profileId = await getProfileIdForUser(userId);
    const cart = await getOrCreateActiveCartRow(profileId);
    await upsertCartLineFromListing(cart.id, snapshot, qty);
    await touchCart(cart.id);

    const refreshed = await getOrCreateActiveCartRow(profileId);
    const items = await loadCartItems(refreshed.id);
    return toCartResponse(refreshed, items);
  }

  async updateItemQuantity(
    userId: string,
    itemId: string,
    quantity: number,
  ): Promise<MarketplaceCartResponse> {
    const profileId = await getProfileIdForUser(userId);
    const cart = await getOrCreateActiveCartRow(profileId);

    if (quantity <= 0) {
      await this.deleteItem(userId, itemId);
      return this.getOrCreateCart(userId);
    }

    const qty = clampQuantity(quantity);
    const updated = await postgresService.query(
      `UPDATE marketplace.cart_items ci
       SET quantity = $1, updated_at = now()
       FROM marketplace.carts c
       WHERE ci.id = $2::uuid
         AND ci.cart_id = c.id
         AND c.id = $3::uuid
         AND c.customer_profile_id = $4::uuid
         AND c.status = 'active'
       RETURNING ci.id`,
      [qty, itemId, cart.id, profileId],
    );
    if (!updated.rows.length) {
      throw new Error("CART_ITEM_NOT_FOUND");
    }

    await touchCart(cart.id);
    const items = await loadCartItems(cart.id);
    const cartRow = await getOrCreateActiveCartRow(profileId);
    return toCartResponse(cartRow, items);
  }

  async deleteItem(userId: string, itemId: string): Promise<MarketplaceCartResponse> {
    const profileId = await getProfileIdForUser(userId);
    const cart = await getOrCreateActiveCartRow(profileId);

    const deleted = await postgresService.query(
      `DELETE FROM marketplace.cart_items ci
       USING marketplace.carts c
       WHERE ci.id = $1::uuid
         AND ci.cart_id = c.id
         AND c.id = $2::uuid
         AND c.customer_profile_id = $3::uuid
         AND c.status = 'active'
       RETURNING ci.id`,
      [itemId, cart.id, profileId],
    );
    if (!deleted.rows.length) {
      throw new Error("CART_ITEM_NOT_FOUND");
    }

    await touchCart(cart.id);
    const items = await loadCartItems(cart.id);
    const cartRow = await getOrCreateActiveCartRow(profileId);
    return toCartResponse(cartRow, items);
  }

  async mergeGuestItems(
    userId: string,
    guestItems: Array<{ listingId: string; quantity: number }>,
  ): Promise<MarketplaceCartResponse> {
    const profileId = await getProfileIdForUser(userId);
    const cart = await getOrCreateActiveCartRow(profileId);

    const merged = new Map<string, number>();
    for (const item of guestItems.slice(0, MAX_MERGE_GUEST_ITEMS)) {
      const listingId = item.listingId?.trim();
      const qty = clampQuantity(item.quantity);
      if (!listingId || qty === 0) continue;
      merged.set(listingId, Math.min(
        (merged.get(listingId) ?? 0) + qty,
        MAX_CART_LINE_QUANTITY,
      ));
    }

    for (const [listingId, quantity] of merged) {
      const snapshot = await resolvePublicListingById(listingId);
      if (!snapshot) continue;
      await upsertCartLineFromListing(cart.id, snapshot, quantity);
    }

    await touchCart(cart.id);
    const items = await loadCartItems(cart.id);
    const cartRow = await getOrCreateActiveCartRow(profileId);
    return toCartResponse(cartRow, items);
  }

  async clearCart(userId: string): Promise<MarketplaceCartResponse> {
    const profileId = await getProfileIdForUser(userId);
    const cart = await getOrCreateActiveCartRow(profileId);
    await postgresService.query(
      `DELETE FROM marketplace.cart_items WHERE cart_id = $1::uuid`,
      [cart.id],
    );
    await touchCart(cart.id);
    return toCartResponse(cart, []);
  }
}

export const marketplaceCartService = new MarketplaceCartService();
