/**
 * Reusable supplier stock/catalog payload simulation for marketplace integration tests.
 *
 * Use for PR-6 scenario matrix and future CSV import, webhook, ERP/WMS, checkout tests.
 *
 * Conflict rule (documented + tested in scenario 8):
 * - Read-time SQL (`SUPPLIER_CATALOG_PUBLIC_AVAILABILITY_SQL`) requires catalog
 *   `availability_status` NOT IN (`out_of_stock`, `discontinued`) AND quantity null or > 0.
 * - When **known quantity** is present, resolver/cart caps use quantity-first rules.
 * - If status is `out_of_stock` but quantity > 0, **SQL status gate hides** the listing
 *   (status wins at browse/resolver SQL layer; cart cannot add).
 * - If quantity is 0 but status is `available`, **quantity wins** → hidden (scenario 7).
 */

import { assertEquals, assertExists } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  deriveAvailabilityStatusFromQuantity,
} from "../../backend/modules/supplier/services/supplierMarketplaceAvailability.ts";
import type { B2bProductAvailabilityStatus } from "../../backend/modules/supplier/types/b2bSupplierProduct.ts";
import type { TestDb } from "./testDb.ts";

export type SupplierStockPayload = {
  availableQuantity: number | null;
  availabilityStatus?: B2bProductAvailabilityStatus;
  /** When `exact`, write status/qty as given (conflict / SQL-layer tests). Default: `normalized`. */
  writeMode?: "normalized" | "exact";
};

export type NormalizedSupplierStockPayload = {
  availableQuantity: number | null;
  availabilityStatus: B2bProductAvailabilityStatus;
};

export type SupplierStockFixture = {
  listingId: string;
  catalogId: string;
  supplierTenantId: string;
  appliedPayload: NormalizedSupplierStockPayload;
  payloadRejected: false;
};

export type SupplierStockPayloadRejected = {
  payloadRejected: true;
  reason: string;
  code: "invalid_available_quantity" | "normalization_failed";
};

export type SimulateSupplierStockPayloadResult =
  | SupplierStockFixture
  | SupplierStockPayloadRejected;

export type PublicListingItem = {
  listingId?: string;
  publicAvailability?: string;
  sellerType?: string;
};

export type SupplierStockScenarioExpectations = {
  listingVisible: boolean;
  publicLabel?: "available" | "limited" | null;
  cartAddAllowed?: boolean;
  cartAddQuantity?: number;
  cartAddExpectedStatus?: number;
  cartAddWithinCapQuantity?: number;
  cartAddOverCapQuantity?: number;
  cartAddOverCapExpectedStatus?: number;
  /** PATCH cart line quantity (bypasses MAX_CART_LINE_QUANTITY add clamp for stock tests). */
  cartUpdateOverCapQuantity?: number;
  cartUpdateOverCapExpectedStatus?: number;
  mergeGuestQuantity?: number;
  mergeExpectedQuantity?: number;
  mergeWarningCode?: string;
  listingDbStatus?: "published";
  payloadRejected?: boolean;
};

export type SupplierStockScenarioCase = {
  id: string;
  description: string;
  payload: SupplierStockPayload;
  expect: SupplierStockScenarioExpectations;
  /** Apply after initial payload (scenarios 9–10). */
  transitionPayload?: SupplierStockPayload;
  transitionExpect?: SupplierStockScenarioExpectations;
};

/**
 * Normalize a supplier stock payload the same way catalog import / dashboard PATCH do.
 * Negative quantities are rejected (DB CHECK also enforces >= 0).
 */
export function normalizeSupplierStockPayload(
  payload: SupplierStockPayload,
):
  | { ok: true; normalized: NormalizedSupplierStockPayload }
  | { ok: false; reason: string; code: SupplierStockPayloadRejected["code"] } {
  const rawQty = payload.availableQuantity;

  if (rawQty != null) {
    if (!Number.isFinite(rawQty) || rawQty < 0) {
      return {
        ok: false,
        reason: "availableQuantity must be non-negative.",
        code: "invalid_available_quantity",
      };
    }
  }

  if (payload.writeMode === "exact") {
    return {
      ok: true,
      normalized: {
        availableQuantity: rawQty,
        availabilityStatus: payload.availabilityStatus ?? "available",
      },
    };
  }

  if (payload.availabilityStatus === "discontinued") {
    return {
      ok: true,
      normalized: {
        availableQuantity: rawQty,
        availabilityStatus: "discontinued",
      },
    };
  }

  const derived = deriveAvailabilityStatusFromQuantity(rawQty);
  const availabilityStatus = derived ??
    payload.availabilityStatus ??
    "available";

  return {
    ok: true,
    normalized: {
      availableQuantity: rawQty,
      availabilityStatus,
    },
  };
}

async function seedSupplierPublishedListing(
  testDb: TestDb,
  normalized: NormalizedSupplierStockPayload,
  opts: { catalogProductStatus?: "active" | "discontinued" } = {},
): Promise<Omit<SupplierStockFixture, "appliedPayload" | "payloadRejected">> {
  const catalogProductStatus = opts.catalogProductStatus ?? "active";

  const tenantRows = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (id, name, schema, domain, tenant_type, is_active)
     VALUES (gen_random_uuid(), $1, $2, $3, 'supplier', true)
     RETURNING id::text AS id`,
    [
      `Stock Scenario Supplier ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      `supplier_scenario_${Date.now()}`,
      `supplier-scenario-${Date.now()}.internal`,
    ],
  );
  const supplierTenantId = tenantRows[0].id;

  await testDb.execute(
    `INSERT INTO supplier_tenants (tenant_id, legal_name, status)
     VALUES ($1::uuid, 'Scenario Wholesaler', 'active')`,
    [supplierTenantId],
  );

  const productRows = await testDb.query<{ id: string }>(
    `INSERT INTO b2b_supplier_products (
       supplier_tenant_id, supplier_sku, display_name, unit_price, currency,
       minimum_order_quantity, pack_size, available_quantity, availability_status,
       regulatory_type, product_type, category, status
     ) VALUES (
       $1::uuid, $2, 'Scenario Product', 12.5000, 'EUR', 1, 1, $3, $4,
       'parapharmacy', 'parapharmacy', 'Wellness', $5
     )
     RETURNING id::text AS id`,
    [
      supplierTenantId,
      `SKU-SCENARIO-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      normalized.availableQuantity,
      normalized.availabilityStatus,
      catalogProductStatus,
    ],
  );
  const catalogId = productRows[0].id;

  const listingRows = await testDb.query<{ id: string }>(
    `INSERT INTO supplier_marketplace_listings (
       supplier_tenant_id, supplier_catalog_item_id, title, public_price_cents,
       currency, category, status, visibility, compliance_status, published_at
     ) VALUES (
       $1::uuid, $2::uuid, 'Scenario Public Listing', 1299, 'EUR', 'Wellness',
       'published', 'public', 'eligible', now()
     )
     RETURNING id::text AS id`,
    [supplierTenantId, catalogId],
  );

  return {
    listingId: listingRows[0].id,
    catalogId,
    supplierTenantId,
  };
}

/** Apply normalized stock fields to an existing catalog row (simulates import/PATCH update). */
export async function applySupplierStockPayloadToCatalog(
  testDb: TestDb,
  catalogId: string,
  payload: SupplierStockPayload,
): Promise<
  | { ok: true; normalized: NormalizedSupplierStockPayload }
  | { ok: false; reason: string; code: SupplierStockPayloadRejected["code"] }
> {
  const result = normalizeSupplierStockPayload(payload);
  if (!result.ok) return result;

  await testDb.execute(
    `UPDATE b2b_supplier_products
        SET available_quantity = $2,
            availability_status = $3,
            updated_at = now()
      WHERE id = $1::uuid`,
    [
      catalogId,
      result.normalized.availableQuantity,
      result.normalized.availabilityStatus,
    ],
  );

  return { ok: true, normalized: result.normalized };
}

export type SimulateSupplierStockPayloadOptions = {
  /** Update existing catalog instead of creating a new listing. */
  catalogId?: string;
  listingId?: string;
  supplierTenantId?: string;
  catalogProductStatus?: "active" | "discontinued";
};

/**
 * Simulate a supplier catalog stock payload against the test database.
 * Creates a published listing + catalog row, or updates an existing catalog row.
 */
export async function simulateSupplierStockPayload(
  testDb: TestDb,
  payload: SupplierStockPayload,
  opts: SimulateSupplierStockPayloadOptions = {},
): Promise<SimulateSupplierStockPayloadResult> {
  const normalized = normalizeSupplierStockPayload(payload);
  if (!normalized.ok) {
    return {
      payloadRejected: true,
      reason: normalized.reason,
      code: normalized.code,
    };
  }

  if (opts.catalogId && opts.listingId && opts.supplierTenantId) {
    await testDb.execute(
      `UPDATE b2b_supplier_products
          SET available_quantity = $2,
              availability_status = $3,
              updated_at = now()
        WHERE id = $1::uuid`,
      [
        opts.catalogId,
        normalized.normalized.availableQuantity,
        normalized.normalized.availabilityStatus,
      ],
    );
    return {
      listingId: opts.listingId,
      catalogId: opts.catalogId,
      supplierTenantId: opts.supplierTenantId,
      appliedPayload: normalized.normalized,
      payloadRejected: false,
    };
  }

  const seeded = await seedSupplierPublishedListing(
    testDb,
    normalized.normalized,
    { catalogProductStatus: opts.catalogProductStatus },
  );

  return {
    ...seeded,
    appliedPayload: normalized.normalized,
    payloadRejected: false,
  };
}

export async function fetchPublicMarketplaceListings(
  baseUrl: string,
): Promise<PublicListingItem[]> {
  const res = await fetch(`${baseUrl}/api/public/marketplace/listings`);
  assertEquals(res.status, 200);
  const body = await res.json() as { items?: PublicListingItem[] };
  return body.items ?? [];
}

export function findPublicListing(
  items: PublicListingItem[],
  listingId: string,
): PublicListingItem | undefined {
  return items.find((item) => item.listingId === listingId);
}

export async function getListingDbStatus(
  testDb: TestDb,
  listingId: string,
): Promise<string> {
  const rows = await testDb.query<{ status: string }>(
    `SELECT status FROM supplier_marketplace_listings WHERE id = $1::uuid`,
    [listingId],
  );
  return rows[0]?.status ?? "";
}

export async function createMarketplaceShopperToken(
  testDb: TestDb,
  baseUrl: string,
): Promise<{ userId: string; token: string }> {
  const email = `scenario-shopper-${Date.now()}@example.com`;
  const password = "ScenarioShop!@#456";
  const { passwordService } = await import(
    "../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword(password);

  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, 'Scenario Shopper', 'patient', r.id, true, true
     FROM public.roles r WHERE r.name = 'patient' LIMIT 1
     RETURNING id::text AS id`,
    [email, hash],
  );
  const userId = users[0].id;

  const loginRes = await fetch(`${baseUrl}/api/marketplace/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const loginData = await loginRes.json() as Record<string, unknown>;
  assertEquals(loginRes.status, 200);
  return { userId, token: String(loginData.access_token) };
}

export async function marketplaceAuthFetch(
  baseUrl: string,
  token: string,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  return fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init.headers as Record<string, string> | undefined),
    },
  });
}

export async function assertPublicListingVisibility(
  baseUrl: string,
  listingId: string,
  expect: Pick<SupplierStockScenarioExpectations, "listingVisible" | "publicLabel">,
): Promise<PublicListingItem | undefined> {
  const items = await fetchPublicMarketplaceListings(baseUrl);
  const match = findPublicListing(items, listingId);

  if (expect.listingVisible) {
    assertExists(match, `Expected listing ${listingId} on public marketplace`);
    if (expect.publicLabel != null) {
      assertEquals(match.publicAvailability, expect.publicLabel);
    }
  } else {
    assertEquals(
      match,
      undefined,
      `Expected listing ${listingId} hidden from public marketplace`,
    );
  }

  return match;
}

export async function assertCartAddBehavior(
  baseUrl: string,
  token: string,
  listingId: string,
  quantity: number,
  expectedStatus: number,
): Promise<Record<string, unknown> | null> {
  const res = await marketplaceAuthFetch(baseUrl, token, "/api/marketplace/cart/items", {
    method: "POST",
    body: JSON.stringify({ listingId, quantity }),
  });
  assertEquals(res.status, expectedStatus);
  if (res.status === 200) {
    return await res.json() as Record<string, unknown>;
  }
  return null;
}

export async function assertGuestMergeBehavior(
  baseUrl: string,
  token: string,
  listingId: string,
  guestQuantity: number,
  expect: Pick<
    SupplierStockScenarioExpectations,
    "mergeExpectedQuantity" | "mergeWarningCode"
  >,
): Promise<void> {
  const res = await marketplaceAuthFetch(baseUrl, token, "/api/marketplace/cart/merge", {
    method: "POST",
    body: JSON.stringify({ items: [{ listingId, quantity: guestQuantity }] }),
  });
  assertEquals(res.status, 200);
  const body = await res.json() as Record<string, unknown>;

  const cart = body.cart as Record<string, unknown>;
  const items = (cart.items ?? []) as Array<Record<string, unknown>>;

  if (expect.mergeExpectedQuantity === 0) {
    assertEquals(items.length, 0);
  } else {
    assertEquals(items.length, 1);
    assertEquals(items[0].quantity, expect.mergeExpectedQuantity);
  }

  if (expect.mergeWarningCode) {
    const warnings = body.mergeWarnings as Array<{ code: string }> | undefined;
    const codes = warnings?.map((w) => w.code) ?? [];
    assertEquals(
      codes.includes(expect.mergeWarningCode),
      true,
      `Expected merge warning ${expect.mergeWarningCode}, got ${codes.join(",")}`,
    );
  }
}

/** Table-driven scenario matrix for PR-6 and future supplier stock ingestion tests. */
export const SUPPLIER_STOCK_SCENARIO_MATRIX: SupplierStockScenarioCase[] = [
  {
    id: "1-available-qty-100",
    description: "available_quantity=100, availability_status=available",
    payload: { availableQuantity: 100, availabilityStatus: "available" },
    expect: {
      listingVisible: true,
      publicLabel: "available",
      cartAddWithinCapQuantity: 50,
      cartUpdateOverCapQuantity: 101,
      cartUpdateOverCapExpectedStatus: 409,
    },
  },
  {
    id: "2-limited-qty-5",
    description: "available_quantity=5, availability_status=limited",
    payload: { availableQuantity: 5, availabilityStatus: "limited" },
    expect: {
      listingVisible: true,
      publicLabel: "limited",
      cartAddWithinCapQuantity: 5,
      cartUpdateOverCapQuantity: 10,
      cartUpdateOverCapExpectedStatus: 409,
    },
  },
  {
    id: "3-out-of-stock-qty-0",
    description: "available_quantity=0, availability_status=out_of_stock",
    payload: { availableQuantity: 0, availabilityStatus: "out_of_stock" },
    expect: {
      listingVisible: false,
      cartAddExpectedStatus: 404,
      mergeGuestQuantity: 2,
      mergeExpectedQuantity: 0,
      mergeWarningCode: "LISTING_NOT_AVAILABLE",
    },
  },
  {
    id: "4-invalid-qty-negative",
    description: "available_quantity=-1 rejected at normalization",
    payload: { availableQuantity: -1, availabilityStatus: "available" },
    expect: {
      listingVisible: false,
      payloadRejected: true,
    },
  },
  {
    id: "5-null-qty-status-available",
    description: "available_quantity=null follows availability_status=available (no cap)",
    payload: { availableQuantity: null, availabilityStatus: "available" },
    expect: {
      listingVisible: true,
      publicLabel: "available",
      cartAddWithinCapQuantity: 99,
    },
  },
  {
    id: "6-discontinued-status",
    description: "availability_status=discontinued hides even when qty=100",
    payload: {
      availableQuantity: 100,
      availabilityStatus: "discontinued",
      writeMode: "exact",
    },
    expect: {
      listingVisible: false,
      cartAddExpectedStatus: 404,
    },
  },
  {
    id: "7-qty-zero-wins-over-available-status",
    description: "available_quantity=0 wins over availability_status=available",
    payload: { availableQuantity: 0, availabilityStatus: "available" },
    expect: {
      listingVisible: false,
      cartAddExpectedStatus: 404,
    },
  },
  {
    id: "8-status-oos-wins-at-sql-when-qty-positive",
    description:
      "availability_status=out_of_stock hides at SQL layer even when available_quantity=50",
    payload: {
      availableQuantity: 50,
      availabilityStatus: "out_of_stock",
      writeMode: "exact",
    },
    expect: {
      listingVisible: false,
      cartAddExpectedStatus: 404,
    },
  },
  {
    id: "9-published-listing-stock-depletion",
    description: "published listing stays published in DB when stock hits 0 (read-time hide)",
    payload: { availableQuantity: 100, availabilityStatus: "available" },
    expect: {
      listingVisible: true,
      publicLabel: "available",
      listingDbStatus: "published",
    },
    transitionPayload: { availableQuantity: 0, availabilityStatus: "out_of_stock" },
    transitionExpect: {
      listingVisible: false,
      listingDbStatus: "published",
      cartAddExpectedStatus: 404,
    },
  },
  {
    id: "10-restock-restores-public-visibility",
    description: "previously hidden by stock returns when qty > 0 and still published",
    payload: { availableQuantity: 0, availabilityStatus: "out_of_stock" },
    expect: {
      listingVisible: false,
    },
    transitionPayload: { availableQuantity: 20, availabilityStatus: "available" },
    transitionExpect: {
      listingVisible: true,
      publicLabel: "available",
      cartAddWithinCapQuantity: 10,
    },
  },
];

export async function runSupplierStockScenarioCase(
  testDb: TestDb,
  baseUrl: string,
  scenario: SupplierStockScenarioCase,
): Promise<void> {
  if (scenario.expect.payloadRejected) {
    const rejected = await simulateSupplierStockPayload(testDb, scenario.payload);
    assertEquals(rejected.payloadRejected, true);
    return;
  }

  const fixture = await simulateSupplierStockPayload(testDb, scenario.payload);
  if (fixture.payloadRejected) {
    throw new Error(`Scenario ${scenario.id}: expected payload to apply`);
  }

  await assertScenarioExpectations(testDb, baseUrl, fixture.listingId, scenario.expect);

  if (scenario.transitionPayload && scenario.transitionExpect) {
    const applied = await applySupplierStockPayloadToCatalog(
      testDb,
      fixture.catalogId,
      scenario.transitionPayload,
    );
    assertEquals(applied.ok, true);
    await assertScenarioExpectations(
      testDb,
      baseUrl,
      fixture.listingId,
      scenario.transitionExpect,
    );
  }
}

async function assertScenarioExpectations(
  testDb: TestDb,
  baseUrl: string,
  listingId: string,
  expect: SupplierStockScenarioExpectations,
): Promise<void> {
  await assertPublicListingVisibility(baseUrl, listingId, {
    listingVisible: expect.listingVisible,
    publicLabel: expect.publicLabel,
  });

  if (expect.listingDbStatus) {
    const dbStatus = await getListingDbStatus(testDb, listingId);
    assertEquals(dbStatus, expect.listingDbStatus);
  }

  const needsCart = expect.cartAddExpectedStatus != null ||
    expect.cartAddWithinCapQuantity != null ||
    expect.cartAddOverCapQuantity != null ||
    expect.cartUpdateOverCapQuantity != null ||
    expect.mergeGuestQuantity != null;

  if (!needsCart) return;

  const { token, userId } = await createMarketplaceShopperToken(testDb, baseUrl);

  try {
    if (expect.cartAddExpectedStatus != null) {
      await assertCartAddBehavior(
        baseUrl,
        token,
        listingId,
        expect.cartAddQuantity ?? 1,
        expect.cartAddExpectedStatus,
      );
    }

    if (expect.cartAddWithinCapQuantity != null) {
      await assertCartAddBehavior(
        baseUrl,
        token,
        listingId,
        expect.cartAddWithinCapQuantity,
        200,
      );
      await marketplaceAuthFetch(baseUrl, token, "/api/marketplace/cart", {
        method: "DELETE",
      });
    }

    if (expect.cartAddOverCapQuantity != null && expect.cartAddOverCapExpectedStatus != null) {
      await assertCartAddBehavior(
        baseUrl,
        token,
        listingId,
        expect.cartAddOverCapQuantity,
        expect.cartAddOverCapExpectedStatus,
      );
    }

    if (
      expect.cartUpdateOverCapQuantity != null &&
      expect.cartUpdateOverCapExpectedStatus != null
    ) {
      const addBody = await assertCartAddBehavior(baseUrl, token, listingId, 1, 200);
      const items = (addBody!.cart as Record<string, unknown>).items as Array<
        Record<string, unknown>
      >;
      const itemId = String(items[0].id);
      const patchRes = await marketplaceAuthFetch(
        baseUrl,
        token,
        `/api/marketplace/cart/items/${encodeURIComponent(itemId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ quantity: expect.cartUpdateOverCapQuantity }),
        },
      );
      assertEquals(patchRes.status, expect.cartUpdateOverCapExpectedStatus);
    }

    if (expect.mergeGuestQuantity != null) {
      await assertGuestMergeBehavior(baseUrl, token, listingId, expect.mergeGuestQuantity, {
        mergeExpectedQuantity: expect.mergeExpectedQuantity ?? 0,
        mergeWarningCode: expect.mergeWarningCode,
      });
    }
  } finally {
    await testDb.execute(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
  }
}
