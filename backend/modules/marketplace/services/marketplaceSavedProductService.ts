/**
 * PR-15 — Marketplace saved product lists (private wishlists).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  assertProfileAllowsMarketplaceAuth,
  ensureMarketplaceCustomerRecords,
  getCustomerProfile,
} from "./marketplaceCustomerProfileService.ts";
import { resolvePublicListingById } from "./marketplacePublicListingResolver.ts";
import { recordSupplierAnalyticsFromSnapshot } from "./marketplaceSupplierAnalyticsRecorder.ts";
import {
  DEFAULT_FAVORITES_LIST_NAME,
  type ListingSaveStateResponse,
  type SavedProductItemResponse,
  type SavedProductListResponse,
} from "../types/savedProductList.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const MAX_LIST_NAME_LEN = 80;
const MAX_LIST_DESC_LEN = 500;

export class MarketplaceSavedProductError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "MarketplaceSavedProductError";
  }
}

function parseUuid(id: string, field: string): string {
  const trimmed = id.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new MarketplaceSavedProductError(`${field} must be a UUID.`, "invalid_id");
  }
  return trimmed;
}

function parseListName(raw: unknown): string {
  const name = String(raw ?? "").trim();
  if (!name) {
    throw new MarketplaceSavedProductError("List name is required.", "LIST_NAME_REQUIRED");
  }
  if (name.length > MAX_LIST_NAME_LEN) {
    throw new MarketplaceSavedProductError(
      `List name must be at most ${MAX_LIST_NAME_LEN} characters.`,
      "LIST_NAME_TOO_LONG",
    );
  }
  return name;
}

function parseOptionalDescription(raw: unknown): string | null {
  if (raw == null || raw === "") return null;
  const value = String(raw).trim();
  if (!value) return null;
  if (value.length > MAX_LIST_DESC_LEN) {
    throw new MarketplaceSavedProductError(
      `Description must be at most ${MAX_LIST_DESC_LEN} characters.`,
      "LIST_DESCRIPTION_TOO_LONG",
    );
  }
  return value;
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

function listingSnapshotMetadata(
  snapshot: Awaited<ReturnType<typeof resolvePublicListingById>>,
): Record<string, unknown> {
  if (!snapshot) return {};
  return {
    publicTitle: snapshot.metadata.publicTitle,
    imageUrl: snapshot.metadata.imageUrl,
    categoryLabel: snapshot.metadata.categoryLabel,
    sellerType: snapshot.metadata.sellerType,
    ...(snapshot.publicAvailability
      ? { publicAvailability: snapshot.publicAvailability }
      : {}),
    unitPriceAmount: snapshot.unitPriceAmount,
    currency: snapshot.currency,
  };
}

function formatPriceLabel(metadata: Record<string, unknown>): string | null {
  const cents = metadata.unitPriceAmount;
  if (cents == null || !Number.isFinite(Number(cents))) return null;
  const currency = String(metadata.currency ?? "EUR");
  return `${currency} ${(Number(cents) / 100).toFixed(2)}`;
}

function mapItemRow(row: Record<string, unknown>): SavedProductItemResponse {
  const meta = (row.metadata ?? {}) as Record<string, unknown>;
  const sellerType = meta.sellerType;
  return {
    id: String(row.id),
    listingId: String(row.listing_id),
    displayName: typeof meta.publicTitle === "string" && meta.publicTitle.trim()
      ? meta.publicTitle
      : "Marketplace item",
    imageUrl: typeof meta.imageUrl === "string" ? meta.imageUrl : null,
    categoryLabel: typeof meta.categoryLabel === "string" ? meta.categoryLabel : null,
    priceLabel: formatPriceLabel(meta),
    sellerType: sellerType === "pharmacy" || sellerType === "supplier"
      ? sellerType
      : null,
    publicAvailability: typeof meta.publicAvailability === "string"
      ? meta.publicAvailability
      : null,
    savedAt: String(row.saved_at),
  };
}

async function mapListRow(
  row: Record<string, unknown>,
): Promise<SavedProductListResponse> {
  const id = String(row.id);
  const countResult = await postgresService.query(
    `SELECT COUNT(*)::int AS n FROM marketplace.saved_product_items WHERE list_id = $1::uuid`,
    [id],
  );
  return {
    id,
    name: String(row.name),
    description: row.description == null ? null : String(row.description),
    isDefault: Boolean(row.is_default),
    visibility: "private",
    itemCount: Number((countResult.rows[0] as Record<string, unknown>).n ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

async function assertListOwned(
  userId: string,
  listId: string,
): Promise<{ listId: string; profileId: string; isDefault: boolean }> {
  const profileId = await getProfileIdForUser(userId);
  const result = await postgresService.query(
    `SELECT id::text, is_default
     FROM marketplace.saved_product_lists
     WHERE id = $1::uuid AND customer_profile_id = $2::uuid
     LIMIT 1`,
    [listId, profileId],
  );
  if (!result.rows.length) {
    throw new MarketplaceSavedProductError("List not found.", "LIST_NOT_FOUND");
  }
  return {
    listId,
    profileId,
    isDefault: Boolean((result.rows[0] as Record<string, unknown>).is_default),
  };
}

async function resolveSavableListing(listingId: string) {
  const snapshot = await resolvePublicListingById(listingId);
  if (!snapshot) {
    throw new MarketplaceSavedProductError(
      "Listing is not available for marketplace save.",
      "LISTING_NOT_SAVABLE",
    );
  }
  return snapshot;
}

export class MarketplaceSavedProductService {
  async ensureDefaultList(userId: string): Promise<SavedProductListResponse> {
    const profileId = await getProfileIdForUser(userId);
    const existing = await postgresService.query(
      `SELECT id::text, name, description, is_default, visibility,
              created_at::text, updated_at::text
       FROM marketplace.saved_product_lists
       WHERE customer_profile_id = $1::uuid AND is_default = true
       LIMIT 1`,
      [profileId],
    );
    if (existing.rows.length) {
      return mapListRow(existing.rows[0] as Record<string, unknown>);
    }

    try {
      const inserted = await postgresService.query(
        `INSERT INTO marketplace.saved_product_lists (
           customer_profile_id, name, is_default, visibility
         ) VALUES ($1::uuid, $2, true, 'private')
         RETURNING id::text, name, description, is_default, visibility,
                   created_at::text, updated_at::text`,
        [profileId, DEFAULT_FAVORITES_LIST_NAME],
      );
      return mapListRow(inserted.rows[0] as Record<string, unknown>);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("idx_marketplace_saved_lists_one_default")) {
        const again = await postgresService.query(
          `SELECT id::text, name, description, is_default, visibility,
                  created_at::text, updated_at::text
           FROM marketplace.saved_product_lists
           WHERE customer_profile_id = $1::uuid AND is_default = true
           LIMIT 1`,
          [profileId],
        );
        if (again.rows.length) {
          return mapListRow(again.rows[0] as Record<string, unknown>);
        }
      }
      throw err;
    }
  }

  async listLists(userId: string): Promise<{ lists: SavedProductListResponse[] }> {
    await this.ensureDefaultList(userId);
    const profileId = await getProfileIdForUser(userId);
    const result = await postgresService.query(
      `SELECT id::text, name, description, is_default, visibility,
              created_at::text, updated_at::text
       FROM marketplace.saved_product_lists
       WHERE customer_profile_id = $1::uuid
       ORDER BY is_default DESC, created_at ASC`,
      [profileId],
    );
    const lists = await Promise.all(
      result.rows.map((row) => mapListRow(row as Record<string, unknown>)),
    );
    return { lists };
  }

  async createList(
    userId: string,
    body: Record<string, unknown>,
  ): Promise<{ list: SavedProductListResponse }> {
    const profileId = await getProfileIdForUser(userId);
    const name = parseListName(body.name);
    const description = parseOptionalDescription(body.description);
    const isDefault = body.isDefault === true || body.is_default === true;

    if (isDefault) {
      await postgresService.query(
        `UPDATE marketplace.saved_product_lists
         SET is_default = false, updated_at = now()
         WHERE customer_profile_id = $1::uuid AND is_default = true`,
        [profileId],
      );
    }

    try {
      const inserted = await postgresService.query(
        `INSERT INTO marketplace.saved_product_lists (
           customer_profile_id, name, description, is_default, visibility
         ) VALUES ($1::uuid, $2, $3, $4, 'private')
         RETURNING id::text, name, description, is_default, visibility,
                   created_at::text, updated_at::text`,
        [profileId, name, description, isDefault],
      );
      return {
        list: await mapListRow(inserted.rows[0] as Record<string, unknown>),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("saved_product_lists_customer_profile_id_name")) {
        throw new MarketplaceSavedProductError(
          "A list with this name already exists.",
          "DUPLICATE_LIST_NAME",
        );
      }
      throw err;
    }
  }

  async updateList(
    userId: string,
    listId: string,
    body: Record<string, unknown>,
  ): Promise<{ list: SavedProductListResponse }> {
    const id = parseUuid(listId, "listId");
    const { profileId, isDefault } = await assertListOwned(userId, id);

    const name = body.name != null ? parseListName(body.name) : null;
    const description = body.description !== undefined
      ? parseOptionalDescription(body.description)
      : undefined;
    const setDefault = body.isDefault === true || body.is_default === true;

    if (setDefault && !isDefault) {
      await postgresService.query(
        `UPDATE marketplace.saved_product_lists
         SET is_default = false, updated_at = now()
         WHERE customer_profile_id = $1::uuid AND is_default = true`,
        [profileId],
      );
    }

    const sets: string[] = ["updated_at = now()"];
    const params: unknown[] = [id, profileId];
    let idx = 3;

    if (name != null) {
      sets.push(`name = $${idx}`);
      params.push(name);
      idx++;
    }
    if (description !== undefined) {
      sets.push(`description = $${idx}`);
      params.push(description);
      idx++;
    }
    if (setDefault) {
      sets.push(`is_default = true`);
    }

    try {
      const updated = await postgresService.query(
        `UPDATE marketplace.saved_product_lists
         SET ${sets.join(", ")}
         WHERE id = $1::uuid AND customer_profile_id = $2::uuid
         RETURNING id::text, name, description, is_default, visibility,
                   created_at::text, updated_at::text`,
        params,
      );
      if (!updated.rows.length) {
        throw new MarketplaceSavedProductError("List not found.", "LIST_NOT_FOUND");
      }
      return {
        list: await mapListRow(updated.rows[0] as Record<string, unknown>),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("saved_product_lists_customer_profile_id_name")) {
        throw new MarketplaceSavedProductError(
          "A list with this name already exists.",
          "DUPLICATE_LIST_NAME",
        );
      }
      throw err;
    }
  }

  async deleteList(userId: string, listId: string): Promise<{ deleted: boolean }> {
    const id = parseUuid(listId, "listId");
    const { profileId, isDefault } = await assertListOwned(userId, id);
    if (isDefault) {
      throw new MarketplaceSavedProductError(
        "The default Favorites list cannot be deleted.",
        "CANNOT_DELETE_DEFAULT_LIST",
      );
    }
    const result = await postgresService.query(
      `DELETE FROM marketplace.saved_product_lists
       WHERE id = $1::uuid AND customer_profile_id = $2::uuid
       RETURNING id::text`,
      [id, profileId],
    );
    return { deleted: result.rows.length > 0 };
  }

  async listItems(
    userId: string,
    listId: string,
  ): Promise<{ list: SavedProductListResponse; items: SavedProductItemResponse[] }> {
    const id = parseUuid(listId, "listId");
    await assertListOwned(userId, id);
    const listRows = await postgresService.query(
      `SELECT id::text, name, description, is_default, visibility,
              created_at::text, updated_at::text
       FROM marketplace.saved_product_lists WHERE id = $1::uuid`,
      [id],
    );
    const itemsResult = await postgresService.query(
      `SELECT id::text, listing_id::text, metadata, saved_at::text
       FROM marketplace.saved_product_items
       WHERE list_id = $1::uuid
       ORDER BY saved_at DESC`,
      [id],
    );
    return {
      list: await mapListRow(listRows.rows[0] as Record<string, unknown>),
      items: itemsResult.rows.map((row) =>
        mapItemRow(row as Record<string, unknown>)
      ),
    };
  }

  async addItem(
    userId: string,
    listId: string,
    body: Record<string, unknown>,
  ): Promise<{ item: SavedProductItemResponse; created: boolean }> {
    const id = parseUuid(listId, "listId");
    await assertListOwned(userId, id);
    const listingId = parseUuid(
      String(body.listingId ?? body.listing_id ?? ""),
      "listingId",
    );
    const snapshot = await resolveSavableListing(listingId);
    const metadata = listingSnapshotMetadata(snapshot);

    const existing = await postgresService.query(
      `SELECT id::text, listing_id::text, metadata, saved_at::text
       FROM marketplace.saved_product_items
       WHERE list_id = $1::uuid AND listing_id = $2::uuid
       LIMIT 1`,
      [id, listingId],
    );
    if (existing.rows.length) {
      return {
        item: mapItemRow(existing.rows[0] as Record<string, unknown>),
        created: false,
      };
    }

    const inserted = await postgresService.query(
      `INSERT INTO marketplace.saved_product_items (
         list_id, listing_id, product_id, seller_tenant_id, metadata
       ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::jsonb)
       RETURNING id::text, listing_id::text, metadata, saved_at::text`,
      [
        id,
        listingId,
        snapshot.productId,
        snapshot.sellerTenantId,
        JSON.stringify(metadata),
      ],
    );

    await postgresService.query(
      `UPDATE marketplace.saved_product_lists SET updated_at = now() WHERE id = $1::uuid`,
      [id],
    );

    const profileId = await getProfileIdForUser(userId);
    recordSupplierAnalyticsFromSnapshot(snapshot, "product_saved", {
      customerProfileId: profileId,
    });

    return {
      item: mapItemRow(inserted.rows[0] as Record<string, unknown>),
      created: true,
    };
  }

  async removeItem(
    userId: string,
    listId: string,
    itemId: string,
  ): Promise<{ removed: boolean }> {
    const lid = parseUuid(listId, "listId");
    const iid = parseUuid(itemId, "itemId");
    await assertListOwned(userId, lid);
    const result = await postgresService.query(
      `DELETE FROM marketplace.saved_product_items
       WHERE id = $1::uuid AND list_id = $2::uuid
       RETURNING id::text`,
      [iid, lid],
    );
    if (result.rows.length) {
      await postgresService.query(
        `UPDATE marketplace.saved_product_lists SET updated_at = now() WHERE id = $1::uuid`,
        [lid],
      );
    }
    return { removed: result.rows.length > 0 };
  }

  async saveListing(
    userId: string,
    listingId: string,
  ): Promise<{ item: SavedProductItemResponse; listId: string }> {
    const defaultList = await this.ensureDefaultList(userId);
    const { item } = await this.addItem(userId, defaultList.id, { listingId });
    return { item, listId: defaultList.id };
  }

  async unsaveListing(userId: string, listingId: string): Promise<{ removed: boolean }> {
    const lid = parseUuid(listingId, "listingId");
    const profileId = await getProfileIdForUser(userId);
    const result = await postgresService.query(
      `DELETE FROM marketplace.saved_product_items spi
       USING marketplace.saved_product_lists spl
       WHERE spi.list_id = spl.id
         AND spl.customer_profile_id = $1::uuid
         AND spi.listing_id = $2::uuid
       RETURNING spi.id::text`,
      [profileId, lid],
    );
    return { removed: result.rows.length > 0 };
  }

  async getListingSaveState(
    userId: string,
    listingId: string,
  ): Promise<ListingSaveStateResponse> {
    const lid = parseUuid(listingId, "listingId");
    const profileId = await getProfileIdForUser(userId);
    const result = await postgresService.query(
      `SELECT spi.id::text AS item_id, spi.list_id::text AS list_id, spl.is_default
       FROM marketplace.saved_product_items spi
       JOIN marketplace.saved_product_lists spl ON spl.id = spi.list_id
       WHERE spl.customer_profile_id = $1::uuid AND spi.listing_id = $2::uuid`,
      [profileId, lid],
    );
    const rows = result.rows as Array<Record<string, unknown>>;
    const defaultRow = rows.find((r) => Boolean(r.is_default));
    return {
      listingId: lid,
      saved: rows.length > 0,
      listIds: rows.map((r) => String(r.list_id)),
      defaultListItemId: defaultRow ? String(defaultRow.item_id) : null,
    };
  }
}

let cached: MarketplaceSavedProductService | null = null;

export function marketplaceSavedProductService(): MarketplaceSavedProductService {
  if (!cached) cached = new MarketplaceSavedProductService();
  return cached;
}

export function _resetMarketplaceSavedProductServiceForTests(): void {
  cached = null;
}
