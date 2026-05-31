/**
 * Pharmacy marketplace publication routes — handler tests.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  getMarketplaceEntitlementHandler,
  publishMarketplaceListingHandler,
} from "../../../backend/modules/prescriptions/routes/pharmacyMarketplace.ts";
import { PharmacyMarketplacePublicationService } from "../../../backend/modules/prescriptions/services/pharmacyMarketplacePublicationService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const LISTING_ID = "22222222-2222-4222-8222-222222222222";

class StubPublicationService extends PharmacyMarketplacePublicationService {
  constructor(private entitled: boolean) {
    super();
  }
  override getEntitlements(_pharmacyTenantId: string) {
    return Promise.resolve({
      enabled: this.entitled,
      reason: this.entitled ? undefined : ("plan_missing_feature" as const),
      listingLimit: null,
      currentPublishedListings: 0,
      planName: this.entitled ? "Pharma Max" : "Pharma Base",
      planKey: this.entitled ? "pharmacist_pharma_max" : "pharmacist_pharma_base",
    });
  }
  override publishListing(_actor: unknown, _listingId: string) {
    if (!this.entitled) {
      return Promise.reject(
        PrescriptionServiceError.forbidden("marketplace_publishing_not_entitled", "upgrade"),
      );
    }
    return Promise.resolve({
      id: LISTING_ID,
      pharmacyTenantId: "66666666-6666-4666-8666-666666666666",
      stockItemId: "11111111-1111-4111-8111-111111111111",
      medicationCatalogId: null,
      regulatoryType: "parapharmacy",
      publicTitle: "Hand cream",
      publicSubtitle: null,
      publicDescription: null,
      publicPrice: "12.50",
      currency: "EUR",
      imageUrl: null,
      categoryLabel: "Cosmetics",
      status: "published" as const,
      visibility: "public" as const,
      complianceStatus: "eligible" as const,
      isPubliclyVisible: true,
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
      user: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", role: "pharmacist" },
      activeContext: {
        tenantId: "66666666-6666-4666-8666-666666666666",
        membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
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

Deno.test("GET entitlement returns enabled flag", testOpts, async () => {
  const { ctx, captured } = fabricate("/api/pharmacy/marketplace/entitlement");
  await getMarketplaceEntitlementHandler(ctx as never, new StubPublicationService(true));
  assertEquals(captured.status, 200);
  assertEquals((captured.body as { enabled: boolean }).enabled, true);
});

Deno.test("publish without entitlement → 403", testOpts, async () => {
  const { ctx, captured } = fabricate(
    `/api/pharmacy/marketplace/listings/${LISTING_ID}/publish`,
    { listingId: LISTING_ID },
  );
  ctx.request.method = "POST";
  await publishMarketplaceListingHandler(ctx as never, new StubPublicationService(false));
  assertEquals(captured.status, 403);
});
