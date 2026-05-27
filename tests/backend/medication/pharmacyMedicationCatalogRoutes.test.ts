/**
 * Handler tests for GET /api/pharmacy/medication-catalog
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { Context } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  getPharmacyMedicationCatalogItemHandler,
  listPharmacyMedicationCatalogFacetsHandler,
  listPharmacyMedicationCatalogHandler,
} from "../../../backend/modules/medication/routes/pharmacyMedicationCatalog.ts";
import {
  pharmacyMedicationCatalogService,
  type PharmacyMedicationCatalogService,
} from "../../../backend/modules/medication/services/pharmacyMedicationCatalogService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PHARMACY_TENANT = "66666666-6666-4666-8666-666666666666";
function fabricate(opts: {
  user?: { id: string; role: string } | null;
  activeContext?: {
    tenantId: string;
    membershipId: string;
    tenantRole?: string;
  } | null;
  search?: string;
} = {}) {
  const captured: { status: number; body: unknown } = { status: 0, body: null };
  const url = new URL(
    `http://test.local/api/pharmacy/medication-catalog${opts.search ?? ""}`,
  );

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: "pharm-1",
        role: "pharmacist",
      },
      activeContext: opts.activeContext === null
        ? undefined
        : opts.activeContext ?? {
          tenantId: PHARMACY_TENANT,
          membershipId: "mem-1",
          tenantRole: "pharmacist",
        },
    },
    request: { url: url.toString() },
    response: {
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
    },
  };
  return { ctx: ctx as unknown as Context, captured };
}

const fakeItem = {
  medicationCatalogId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  code: "3400930000000",
  codeSystem: "CIP13",
  sourceSystem: "BDPM",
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
  country: "FR",
  language: "fr",
};

const fakeFacets = {
  total: 100,
  pharmacy: 80,
  parapharmacy: 20,
  marketplaceEligible: 15,
  segments: {
    pharmacy: {
      total: 80,
      subcategories: { prescription_medications: 50, allergy_relief: 10 },
    },
    parapharmacy: {
      total: 20,
      subcategories: { skincare: 5, vitamins_supplements: 8 },
    },
  },
};

const fakeService: PharmacyMedicationCatalogService = {
  search: async () => ({
    items: [fakeItem],
    total: 1,
  }),
  getFacets: async () => fakeFacets,
  getById: async () => fakeItem,
} as unknown as PharmacyMedicationCatalogService;

Deno.test({
  name: "pharmacy medication catalog facets — pharmacist 200",
  ...testOpts,
}, async () => {
  const captured: { status: number; body: unknown } = { status: 0, body: null };
  const ctx = {
    state: {
      user: { id: "pharm-1", role: "pharmacist" },
      activeContext: {
        tenantId: PHARMACY_TENANT,
        membershipId: "mem-1",
        tenantRole: "pharmacist",
      },
    },
    request: {
      url: "http://test.local/api/pharmacy/medication-catalog/facets",
    },
    response: {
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
    },
  };
  await listPharmacyMedicationCatalogFacetsHandler(fakeService)(
    ctx as unknown as Context,
  );
  assertEquals(captured.status, 200);
  const body = captured.body as typeof fakeFacets;
  assertEquals(body.pharmacy, 80);
  assertEquals(body.parapharmacy, 20);
});

Deno.test({
  name: "pharmacy medication catalog — pharmacist 200",
  ...testOpts,
}, async () => {
  const { ctx, captured } = fabricate();
  await listPharmacyMedicationCatalogHandler(fakeService)(ctx);
  assertEquals(captured.status, 200);
  const body = captured.body as {
    items: Array<Record<string, unknown>>;
  };
  assertEquals(body.items.length, 1);
  assertEquals(body.items[0].importBatchId, undefined);
  assertEquals(body.items[0].metadata, undefined);
  assertEquals(body.items[0].id, undefined);
});

Deno.test({
  name: "pharmacy medication catalog — patient 403",
  ...testOpts,
}, async () => {
  const { ctx, captured } = fabricate({
    user: { id: "pat-1", role: "patient" },
    activeContext: {
      tenantId: PHARMACY_TENANT,
      membershipId: "mem-pat",
      tenantRole: "patient",
    },
  });
  await listPharmacyMedicationCatalogHandler(pharmacyMedicationCatalogService)(
    ctx,
  );
  assertEquals(captured.status, 403);
});

Deno.test({
  name: "pharmacy medication catalog — unauthenticated 401",
  ...testOpts,
}, async () => {
  const { ctx, captured } = fabricate({ user: null, activeContext: null });
  await listPharmacyMedicationCatalogHandler(fakeService)(ctx);
  assertEquals(captured.status, 401);
});

Deno.test({
  name: "pharmacy medication catalog detail — pharmacist 200",
  ...testOpts,
}, async () => {
  const captured: { status: number; body: unknown } = { status: 0, body: null };
  const ctx = {
    state: {
      user: { id: "pharm-1", role: "pharmacist" },
      activeContext: {
        tenantId: PHARMACY_TENANT,
        membershipId: "mem-1",
        tenantRole: "pharmacist",
      },
    },
    params: { medicationCatalogId: fakeItem.medicationCatalogId },
    response: {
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
    },
  };
  await getPharmacyMedicationCatalogItemHandler(fakeService)(
    ctx as unknown as import("https://deno.land/x/oak@v12.6.1/mod.ts").RouterContext<
      "/api/pharmacy/medication-catalog/:medicationCatalogId"
    >,
  );
  assertEquals(captured.status, 200);
  const body = captured.body as { medicationCatalogId: string };
  assertEquals(body.medicationCatalogId, fakeItem.medicationCatalogId);
});
