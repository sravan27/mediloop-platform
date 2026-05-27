/**
 * Pharmacy marketplace products routes — handler-level tests.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  getMarketplaceProductHandler,
  listMarketplaceProductsHandler,
  upsertMarketplaceProductHandler,
} from "../../../backend/modules/prescriptions/routes/pharmacyMarketplaceProducts.ts";
import { PharmacyMarketplaceProductService } from "../../../backend/modules/prescriptions/services/pharmacyMarketplaceProductService.ts";
import type { PharmacyMarketplaceProductListItem } from "../../../backend/modules/prescriptions/types/pharmacyMarketplaceProduct.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const eligibleItem: PharmacyMarketplaceProductListItem = {
  stockItemId: "11111111-1111-4111-8111-111111111111",
  listingId: null,
  medicationCode: "999",
  medicationCodeSystem: "CIP",
  medicationName: "Hand cream",
  medicationCatalogId: null,
  catalogDisplayName: null,
  quantityAvailable: 4,
  reorderThreshold: 2,
  availabilityStatus: "in_stock",
  isLowStock: false,
  salePrice: null,
  regulatoryType: "cosmetic",
  publicTitle: "Hand cream",
  publicSubtitle: null,
  publicDescription: null,
  publicPrice: "12.50",
  imageUrl: null,
  categoryLabel: "Cosmetics",
  isPubliclyVisible: false,
  status: "draft",
  visibility: "hidden",
  complianceStatus: "eligible",
  hasListing: true,
  isParapharmacy: false,
};

class StubService extends PharmacyMarketplaceProductService {
  constructor() {
    super({} as never);
  }
  override list(
    _actor: PrescriptionActor,
    _query: Parameters<PharmacyMarketplaceProductService["list"]>[1],
  ) {
    return Promise.resolve({ items: [eligibleItem], total: 1 });
  }
  override getByStockItemId(_actor: PrescriptionActor, stockItemId: string) {
    if (stockItemId !== eligibleItem.stockItemId) {
      return Promise.reject(new Error("not found"));
    }
    return Promise.resolve(eligibleItem);
  }
  override upsert(_actor: PrescriptionActor, stockItemId: string) {
    return Promise.resolve({ ...eligibleItem, stockItemId, isPubliclyVisible: true });
  }
}

interface CapturedResponse {
  status: number;
  body: unknown;
}
function fabricate(opts: {
  user?: { id: string; role: string } | null;
  activeContext?: { tenantId: string; membershipId: string } | null;
  params?: Record<string, string>;
  queryString?: string;
  jsonBody?: unknown;
  method?: string;
}) {
  const captured: CapturedResponse = { status: 0, body: null };
  const path = opts.params?.stockItemId
    ? `/api/pharmacy/marketplace-products/${opts.params.stockItemId}`
    : "/api/pharmacy/marketplace-products";
  const url = new URL(`http://test.local${path}${opts.queryString ? `?${opts.queryString}` : ""}`);

  const ctx = {
    state: {
      user: opts.user === null
        ? undefined
        : opts.user ?? { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", role: "pharmacist" },
      activeContext: opts.activeContext === null
        ? undefined
        : opts.activeContext ?? {
          tenantId: "66666666-6666-4666-8666-666666666666",
          membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        },
    },
    params: opts.params ?? {},
    request: {
      url,
      method: opts.method ?? "GET",
      headers: new Headers({
        "content-type": "application/json",
        "content-length": opts.jsonBody ? "2" : "0",
      }),
      body: ({ type }: { type: string }) => {
        if (type !== "json") throw new Error("json only");
        return { value: Promise.resolve(opts.jsonBody ?? {}) };
      },
    },
    response: {
      headers: new Headers(),
      get status() {
        return captured.status;
      },
      set status(v: number) {
        captured.status = v;
      },
      get body() {
        return captured.body;
      },
      set body(v: unknown) {
        captured.body = v;
      },
      type: undefined as string | undefined,
    },
  };
  return { ctx, captured };
}

Deno.test("GET list returns marketplace products", testOpts, async () => {
  const { ctx, captured } = fabricate({});
  await listMarketplaceProductsHandler(new StubService())(ctx as never);
  assertEquals(captured.status, 200);
  const body = captured.body as { total: number; items: unknown[] };
  assertEquals(body.total, 1);
});

Deno.test("GET detail returns single product", testOpts, async () => {
  const { ctx, captured } = fabricate({
    params: { stockItemId: eligibleItem.stockItemId },
  });
  await getMarketplaceProductHandler(new StubService())(ctx as never);
  assertEquals(captured.status, 200);
});

Deno.test("PUT upsert returns updated product", testOpts, async () => {
  const { ctx, captured } = fabricate({
    method: "PUT",
    params: { stockItemId: eligibleItem.stockItemId },
    jsonBody: { isPubliclyVisible: true },
  });
  await upsertMarketplaceProductHandler(new StubService())(ctx as never);
  assertEquals(captured.status, 200);
  const body = captured.body as { isPubliclyVisible: boolean };
  assertEquals(body.isPubliclyVisible, true);
});

Deno.test("unauthenticated list returns 401", testOpts, async () => {
  const { ctx, captured } = fabricate({ user: null, activeContext: null });
  await listMarketplaceProductsHandler(new StubService())(ctx as never);
  assertEquals(captured.status, 401);
});
