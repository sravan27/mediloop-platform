/**
 * Pharmacy medication catalog service — auth + safe DTO mapping.
 */

import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { MedicationCatalogSearchFilters } from "../../../backend/modules/medication/repositories/medicationCatalogSearchRepository.ts";
import { PharmacyMedicationCatalogService } from "../../../backend/modules/medication/services/pharmacyMedicationCatalogService.ts";
import type { MedicationCatalogSearchRepository } from "../../../backend/modules/medication/repositories/medicationCatalogSearchRepository.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const pharmacist: PrescriptionActor = {
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  role: "pharmacist",
  tenantId: "66666666-6666-4666-8666-666666666666",
  membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
};

const rxRow = {
  medicationCatalogId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  code: "3400930000000",
  codeSystem: "CIP13" as const,
  sourceSystem: "BDPM" as const,
  normalizedDisplayName: "Doliprane 500 mg",
  brandName: "Doliprane",
  genericName: null,
  activeSubstance: "PARACETAMOL",
  strength: "500 mg",
  dosageForm: "comprimé",
  routeOfAdministration: null,
  packageUnitCount: null,
  packageUnitType: null,
  atcCode: "N02BE01",
  prescriptionRequired: true,
  securedPrescriptionRequired: false,
  controlledSubstanceFlag: false,
  isOtc: false,
  isParapharmacy: false,
  isMarketplaceEligible: false,
  marketplaceBlockReason: "prescription_required",
  marketingAuthorizationStatus: "authorized",
  country: "FR" as const,
  language: "fr",
};

const securedRow = {
  ...rxRow,
  code: "9999999999999",
  normalizedDisplayName: "Morphine 10 mg",
  prescriptionRequired: true,
  securedPrescriptionRequired: true,
  controlledSubstanceFlag: true,
};

Deno.test({
  name: "pharmacy catalog search allows pharmacist with capability",
  ...testOpts,
}, async () => {
  let searched = false;
  const repo = {
    search: async () => {
      searched = true;
      return { items: [rxRow, securedRow], total: 2 };
    },
  } as unknown as MedicationCatalogSearchRepository;

  const service = new PharmacyMedicationCatalogService(repo);
  const result = await service.search(pharmacist, { search: "dolip" });

  assertEquals(searched, true);
  assertEquals(result.total, 2);
  assertEquals(result.items[1].securedPrescriptionRequired, true);
  assertEquals(result.items[1].controlledSubstanceFlag, true);
});

Deno.test({
  name: "pharmacy catalog search rejects patient role",
  ...testOpts,
}, async () => {
  const repo = {
    search: async () => ({ items: [], total: 0 }),
  } as unknown as MedicationCatalogSearchRepository;
  const service = new PharmacyMedicationCatalogService(repo);

  const err = await assertRejects(
    () =>
      service.search({
        ...pharmacist,
        role: "patient",
      }, {}),
    PrescriptionServiceError,
  );
  assertEquals(err.code, "role_cannot_access_pharmacy");
});

Deno.test({
  name: "pharmacy catalog search rejects doctor without capability",
  ...testOpts,
}, async () => {
  const repo = {
    search: async () => ({ items: [], total: 0 }),
  } as unknown as MedicationCatalogSearchRepository;
  const service = new PharmacyMedicationCatalogService(repo);

  const err = await assertRejects(
    () =>
      service.search({
        ...pharmacist,
        role: "doctor",
      }, {}),
    PrescriptionServiceError,
  );
  assertEquals(err.code, "role_cannot_access_pharmacy");
});

Deno.test({
  name: "pharmacy catalog search allows empty query with default name sort",
  ...testOpts,
}, async () => {
  let capturedFilters: MedicationCatalogSearchFilters | null = null;
  const repo = {
    search: async (filters: MedicationCatalogSearchFilters) => {
      capturedFilters = filters;
      return { items: [rxRow], total: 1 };
    },
  } as unknown as MedicationCatalogSearchRepository;

  const service = new PharmacyMedicationCatalogService(repo);
  await service.search(pharmacist, { limit: 20, offset: 0 });

  assertEquals(capturedFilters !== null, true);
  const filters = capturedFilters as unknown as MedicationCatalogSearchFilters;
  assertEquals(filters.search, undefined);
  assertEquals(filters.sortBy, "name");
  assertEquals(filters.sortDir, "asc");
  assertEquals(filters.limit, 20);
  assertEquals(filters.activeOnly, true);
});

Deno.test({
  name: "pharmacy catalog search passes catalogSegment to repository",
  ...testOpts,
}, async () => {
  let capturedFilters: MedicationCatalogSearchFilters | null = null;
  const repo = {
    search: async (filters: MedicationCatalogSearchFilters) => {
      capturedFilters = filters;
      return { items: [], total: 0 };
    },
  } as unknown as MedicationCatalogSearchRepository;

  const service = new PharmacyMedicationCatalogService(repo);
  await service.search(pharmacist, { catalogSegment: "parapharmacy" });

  const filters = capturedFilters as unknown as MedicationCatalogSearchFilters;
  assertEquals(filters.catalogSegment, "parapharmacy");
});

Deno.test({
  name: "pharmacy catalog facets delegates to repository countFacets",
  ...testOpts,
}, async () => {
  let facetCalled = false;
  const repo = {
    search: async () => ({ items: [], total: 0 }),
    countFacets: async () => {
      facetCalled = true;
      return {
        total: 10,
        pharmacy: 8,
        parapharmacy: 2,
        marketplaceEligible: 2,
        segments: {
          pharmacy: { total: 8, subcategories: {} },
          parapharmacy: { total: 2, subcategories: {} },
        },
      };
    },
  } as unknown as MedicationCatalogSearchRepository;

  const service = new PharmacyMedicationCatalogService(repo);
  const facets = await service.getFacets(pharmacist, { search: "dolip" });

  assertEquals(facetCalled, true);
  assertEquals(facets.parapharmacy, 2);
  assertEquals(facets.segments.pharmacy.total, 8);
});

Deno.test({
  name: "pharmacy catalog getById allows pharmacist with capability",
  ...testOpts,
}, async () => {
  let loaded = false;
  const repo = {
    search: async () => ({ items: [], total: 0 }),
    getById: async () => {
      loaded = true;
      return rxRow;
    },
  } as unknown as MedicationCatalogSearchRepository;

  const service = new PharmacyMedicationCatalogService(repo);
  const item = await service.getById(
    pharmacist,
    rxRow.medicationCatalogId,
  );

  assertEquals(loaded, true);
  assertEquals(item?.medicationCatalogId, rxRow.medicationCatalogId);
});
