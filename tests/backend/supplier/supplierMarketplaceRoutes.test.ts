/**
 * Supplier marketplace publication routes — handler tests.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  getSupplierMarketplaceEntitlementHandler,
  publishSupplierMarketplaceListingHandler,
} from "../../../backend/modules/supplier/routes/supplierMarketplace.ts";
import { SupplierMarketplacePublicationService } from "../../../backend/modules/supplier/services/supplierMarketplacePublicationService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
const LISTING_ID = "33333333-3333-4333-8333-333333333333";

class StubSupplierPublicationService extends SupplierMarketplacePublicationService {
  constructor(private entitled: boolean) {
    super();
  }

  override getEntitlements(_supplierTenantId: string) {
    return Promise.resolve({
      enabled: this.entitled,
      reason: this.entitled ? undefined : ("plan_missing_feature" as const),
      listingLimit: null,
      currentPublishedListings: 0,
      planName: this.entitled ? "Supplier Pro" : null,
      planKey: this.entitled ? "supplier_pro" : null,
    });
  }

  override publishListing(_actor: unknown, _listingId: string) {
    if (!this.entitled) {
      return Promise.reject(
        PrescriptionServiceError.forbidden(
          "marketplace_publishing_not_entitled",
          "upgrade",
        ),
      );
    }
    return Promise.resolve({
      id: LISTING_ID,
      supplierTenantId: "22222222-2222-4222-8222-222222222222",
      supplierCatalogItemId: "11111111-1111-4111-8111-111111111111",
      title: "Vitamin D",
      description: null,
      publicPriceCents: 1299,
      currency: "EUR",
      imagesJson: null,
      category: "Supplements",
      subcategory: null,
      status: "published" as const,
      visibility: "public" as const,
      complianceStatus: "eligible" as const,
      publishedAt: new Date().toISOString(),
      unpublishedAt: null,
      createdByUserId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }
}

function fabricate(path: string, params: Record<string, string> = {}) {
  const captured = { status: 0, body: null as unknown };
  const url = new URL(`http://test.local${path}`);
  const ctx = {
    state: {
      user: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", role: "supplier_admin" },
      activeContext: {
        tenantId: "22222222-2222-4222-8222-222222222222",
        membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        tenantRole: "supplier_admin",
      },
    },
    params,
    request: { url, method: "GET", headers: new Headers() },
    response: {
      headers: new Headers(),
      get status() { return captured.status; },
      set status(v: number) { captured.status = v; },
      get body() { return captured.body; },
      set body(v: unknown) { captured.body = v; },
      type: undefined as string | undefined,
    },
  };
  return { ctx, captured };
}

Deno.test("GET supplier entitlement returns enabled flag", testOpts, async () => {
  const { ctx, captured } = fabricate("/api/supplier/marketplace/entitlement");
  await getSupplierMarketplaceEntitlementHandler(ctx, new StubSupplierPublicationService(true));
  assertEquals(captured.status, 200);
  assertEquals((captured.body as { enabled: boolean }).enabled, true);
});

Deno.test("publish without entitlement → 403", testOpts, async () => {
  const { ctx, captured } = fabricate(
    `/api/supplier/marketplace/listings/${LISTING_ID}/publish`,
    { listingId: LISTING_ID },
  );
  ctx.request.method = "POST";
  await publishSupplierMarketplaceListingHandler(
    ctx,
    new StubSupplierPublicationService(false),
  );
  assertEquals(captured.status, 403);
});
