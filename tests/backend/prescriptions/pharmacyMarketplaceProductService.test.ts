/**
 * Pharmacy marketplace product service — unit tests (mocked repository).
 */

import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacyMarketplaceProductService } from "../../../backend/modules/prescriptions/services/pharmacyMarketplaceProductService.ts";
import type { PharmacyMarketplaceListingRepository } from "../../../backend/modules/prescriptions/repositories/pharmacyMarketplaceListingRepository.ts";
import type { PharmacyMarketplaceProductListItem, PharmacyMarketplaceListing } from "../../../backend/modules/prescriptions/types/pharmacyMarketplaceProduct.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const entitlementAllowAll = {
  assertPublishingEnabled: () => Promise.resolve(),
};

const publishGuardAllowAll = () =>
  Promise.resolve({
    allowed: true,
    complianceStatus: "eligible" as const,
    reasons: [] as string[],
  });

const actor: PrescriptionActor = {
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  role: "pharmacist",
  tenantId: "66666666-6666-4666-8666-666666666666",
  membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
};

const eligibleItem: PharmacyMarketplaceProductListItem = {
  stockItemId: "11111111-1111-4111-8111-111111111111",
  listingId: null,
  medicationCode: "123",
  medicationCodeSystem: "CIP",
  medicationName: "Vitamin C",
  medicationCatalogId: null,
  catalogDisplayName: null,
  quantityAvailable: 10,
  reorderThreshold: 5,
  availabilityStatus: "in_stock",
  isLowStock: false,
  salePrice: 9.99,
  regulatoryType: null,
  publicTitle: "Vitamin C",
  publicSubtitle: null,
  publicDescription: null,
  publicPrice: null,
  imageUrl: null,
  categoryLabel: null,
  isPubliclyVisible: false,
  status: null,
  visibility: null,
  complianceStatus: null,
  hasListing: false,
  isParapharmacy: true,
};

function mockRepo(
  overrides: Partial<PharmacyMarketplaceListingRepository> = {},
): PharmacyMarketplaceListingRepository {
  return {
    listEligibleProducts: async () => [eligibleItem],
    countEligibleProducts: async () => 1,
    findProductByStockItemId: async () => eligibleItem,
    findEligibleStockRow: async () => ({
      stockItemId: eligibleItem.stockItemId,
      medicationName: eligibleItem.medicationName,
      medicationCatalogId: null,
      quantityAvailable: 10,
      reorderThreshold: 5,
      availabilityStatus: "in_stock",
      salePrice: 9.99,
      prescriptionRequired: false,
      securedPrescriptionRequired: false,
      controlledSubstanceFlag: false,
      isParapharmacy: true,
    }),
    findListingByStockItemId: async () => null,
    countFacets: async () => ({
      total: 1,
      pharmacy: 0,
      parapharmacy: 1,
      published: 0,
      unpublished: 1,
      segments: {
        pharmacy: { total: 0, subcategories: {} },
        parapharmacy: { total: 1, subcategories: {} },
      },
    }),
    upsertListing: async () =>
      ({
        id: "22222222-2222-4222-8222-222222222222",
        pharmacyTenantId: actor.tenantId,
        stockItemId: eligibleItem.stockItemId,
        regulatoryType: "parapharmacy",
        publicTitle: "Vitamin C",
        publicSubtitle: null,
        publicDescription: null,
        publicPrice: null,
        imageUrl: null,
        categoryLabel: null,
        isPubliclyVisible: true,
        status: "draft",
        visibility: "hidden",
        complianceStatus: "eligible",
        publishedAt: null,
        unpublishedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }) satisfies PharmacyMarketplaceListing,
    ...overrides,
  } as PharmacyMarketplaceListingRepository;
}

function productService(
  repo: PharmacyMarketplaceListingRepository = mockRepo(),
): PharmacyMarketplaceProductService {
  return new PharmacyMarketplaceProductService(
    repo,
    entitlementAllowAll as never,
    publishGuardAllowAll,
  );
}

Deno.test("list returns eligible marketplace products", testOpts, async () => {
  const service = productService();
  const result = await service.list(actor, {});
  assertEquals(result.total, 1);
  assertEquals(result.items[0].medicationName, "Vitamin C");
});

Deno.test("upsert rejects Rx regulation type", testOpts, async () => {
  const service = productService();
  await assertRejects(
    () =>
      service.upsert(actor, eligibleItem.stockItemId, {
        regulatoryType: "prescription_required",
      }),
    PrescriptionServiceError,
  );
});

Deno.test("upsert toggles visibility for eligible stock", testOpts, async () => {
  let visible = false;
  const repo = mockRepo({
    upsertListing: async (input) => {
      visible = input.isPubliclyVisible;
      return {
        id: "22222222-2222-4222-8222-222222222222",
        pharmacyTenantId: actor.tenantId,
        stockItemId: eligibleItem.stockItemId,
        regulatoryType: "parapharmacy",
        publicTitle: input.publicTitle,
        publicSubtitle: null,
        publicDescription: null,
        publicPrice: null,
        imageUrl: null,
        categoryLabel: null,
        isPubliclyVisible: input.isPubliclyVisible,
        status: "draft",
        visibility: "hidden",
        complianceStatus: "eligible",
        publishedAt: null,
        unpublishedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } satisfies PharmacyMarketplaceListing;
    },
    findProductByStockItemId: async () => ({
      ...eligibleItem,
      isPubliclyVisible: visible,
      hasListing: true,
    }),
  });
  const service = productService(repo);
  const updated = await service.upsert(actor, eligibleItem.stockItemId, {
    isPubliclyVisible: true,
  });
  assertEquals(updated.isPubliclyVisible, true);
});

Deno.test("getByStockItemId 404 when not eligible", testOpts, async () => {
  const service = productService(
    mockRepo({ findProductByStockItemId: async () => null }),
  );
  await assertRejects(
    () => service.getByStockItemId(actor, eligibleItem.stockItemId),
    PrescriptionServiceError,
  );
});

Deno.test("getFacets returns segment counts", testOpts, async () => {
  const service = productService();
  const facets = await service.getFacets(actor, {});
  assertEquals(facets.total, 1);
  assertEquals(facets.parapharmacy, 1);
  assertEquals(facets.segments.parapharmacy.total, 1);
});

Deno.test("publishFromStock creates draft parapharmacy listing", testOpts, async () => {
  let savedRegulatory: string | null = null;
  const repo = mockRepo({
    upsertListing: async (input) => {
      savedRegulatory = input.regulatoryType;
      return {
        id: "22222222-2222-4222-8222-222222222222",
        pharmacyTenantId: actor.tenantId,
        stockItemId: eligibleItem.stockItemId,
        regulatoryType: input.regulatoryType,
        publicTitle: input.publicTitle,
        publicSubtitle: null,
        publicDescription: null,
        publicPrice: null,
        imageUrl: null,
        categoryLabel: null,
        isPubliclyVisible: input.isPubliclyVisible,
        status: "draft",
        visibility: "hidden",
        complianceStatus: "eligible",
        publishedAt: null,
        unpublishedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } satisfies PharmacyMarketplaceListing;
    },
    findProductByStockItemId: async () => ({
      ...eligibleItem,
      hasListing: true,
      regulatoryType: "parapharmacy",
    }),
  });
  const service = productService(repo);
  const item = await service.publishFromStock(actor, eligibleItem.stockItemId);
  assertEquals(savedRegulatory, "parapharmacy");
  assertEquals(item.hasListing, true);
});
