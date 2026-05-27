/**
 * Handler tests for prescriber medication catalog routes.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { Context } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  getPrescriberMedicationCatalogItemHandler,
  listPrescriberMedicationCatalogHandler,
} from "../../../backend/modules/medication/routes/prescriberMedicationCatalog.ts";
import {
  prescriberMedicationCatalogService,
  type PrescriberMedicationCatalogService,
} from "../../../backend/modules/medication/services/prescriberMedicationCatalogService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const CABINET_TENANT = "11111111-1111-4111-8111-111111111111";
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
    `http://test.local/api/prescriptions/medication-catalog${opts.search ?? ""}`,
  );

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: "doc-1",
        role: "doctor",
      },
      activeContext: opts.activeContext === null
        ? undefined
        : opts.activeContext ?? {
          tenantId: CABINET_TENANT,
          membershipId: "mem-doc-1",
          tenantRole: "doctor",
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
      type: "",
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

const fakeService: PrescriberMedicationCatalogService = {
  search: async () => ({
    items: [fakeItem],
    total: 1,
  }),
  getById: async () => fakeItem,
} as unknown as PrescriberMedicationCatalogService;

Deno.test({
  name: "prescriber medication catalog — doctor 200",
  ...testOpts,
}, async () => {
  const { ctx, captured } = fabricate();
  await listPrescriberMedicationCatalogHandler(fakeService)(ctx);
  assertEquals(captured.status, 200);
  const body = captured.body as { items: Array<Record<string, unknown>> };
  assertEquals(body.items.length, 1);
  assertEquals(body.items[0].code, fakeItem.code);
});

Deno.test({
  name: "prescriber medication catalog — patient 403",
  ...testOpts,
}, async () => {
  const { ctx, captured } = fabricate({
    user: { id: "pat-1", role: "patient" },
    activeContext: {
      tenantId: CABINET_TENANT,
      membershipId: "mem-pat",
      tenantRole: "patient",
    },
  });
  await listPrescriberMedicationCatalogHandler(
    prescriberMedicationCatalogService,
  )(ctx);
  assertEquals(captured.status, 403);
});

Deno.test({
  name: "prescriber medication catalog — unauthenticated 401",
  ...testOpts,
}, async () => {
  const { ctx, captured } = fabricate({ user: null, activeContext: null });
  await listPrescriberMedicationCatalogHandler(fakeService)(ctx);
  assertEquals(captured.status, 401);
});

Deno.test({
  name: "prescriber medication catalog detail — doctor 200",
  ...testOpts,
}, async () => {
  const captured: { status: number; body: unknown } = { status: 0, body: null };
  const ctx = {
    state: {
      user: { id: "doc-1", role: "doctor" },
      activeContext: {
        tenantId: CABINET_TENANT,
        membershipId: "mem-doc-1",
        tenantRole: "doctor",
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
      type: "",
    },
  };
  await getPrescriberMedicationCatalogItemHandler(fakeService)(
    ctx as unknown as import("https://deno.land/x/oak@v12.6.1/mod.ts").RouterContext<
      "/api/prescriptions/medication-catalog/:medicationCatalogId"
    >,
  );
  assertEquals(captured.status, 200);
  const body = captured.body as { medicationCatalogId: string };
  assertEquals(body.medicationCatalogId, fakeItem.medicationCatalogId);
});
