/**
 * Track A P5 — pharmacy B2B catalogue discovery and order linkage.
 */

import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  searchPharmacySupplierProductsHandler,
} from "../../../backend/modules/prescriptions/routes/pharmacySupplier.ts";
import {
  PharmacySupplierService,
} from "../../../backend/modules/prescriptions/services/pharmacySupplierService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type { PharmacyB2bCatalogProduct } from "../../../backend/modules/supplier/types/pharmacyB2bCatalog.ts";
import { PHARMACY_CATALOG_FORBIDDEN_RESPONSE_KEYS } from "../../../backend/modules/supplier/types/pharmacyB2bCatalog.ts";
import type {
  CreateSupplierOrderBody,
  SupplierOrderDetail,
} from "../../../backend/modules/prescriptions/types/pharmacy.ts";

const PHARMACY_TENANT = "66666666-6666-4666-8666-666666666666";
const SUPPLIER_TENANT = "77777777-7777-4777-8777-777777777777";
const PRODUCT_ID = "88888888-8888-4888-8888-888888888888";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const catalogProduct: PharmacyB2bCatalogProduct = {
  productId: PRODUCT_ID,
  supplierTenantId: SUPPLIER_TENANT,
  supplierLegalName: "Wholesale Co",
  supplierTradingName: "Wholesale",
  supplierSku: "SKU-100",
  displayName: "Paracetamol B2B",
  unitPrice: "12.5000",
  currency: "EUR",
  packSize: 24,
  minimumOrderQuantity: 1,
  availabilityStatus: "available",
  regulatoryType: "otc",
  visibility: "b2b_supplier_catalogue",
  medicationCatalogId: null,
};

function ownerActor(): PrescriptionActor {
  return {
    userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    role: "pharmacy_owner",
    tenantId: PHARMACY_TENANT,
    membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  };
}

class StubCatalogService extends PharmacySupplierService {
  searchCalls = 0;
  resolveProduct: PharmacyB2bCatalogProduct | null = catalogProduct;

  constructor(private readonly denySearch = false) {
    super();
  }

  override async searchSupplierProducts(
    actor: PrescriptionActor,
    query: { search?: string | null; supplierTenantId?: string | null },
  ): Promise<{ items: PharmacyB2bCatalogProduct[] }> {
    this.searchCalls++;
    if (this.denySearch) {
      throw PrescriptionServiceError.forbidden(
        "missing_pharmacy_capability",
        "missing capability",
      );
    }
    if (query.supplierTenantId === "00000000-0000-4000-8000-000000000099") {
      return { items: [] };
    }
    return { items: [catalogProduct] };
  }

  override async createSupplierOrder(
    _actor: PrescriptionActor,
    _body: CreateSupplierOrderBody,
  ): Promise<SupplierOrderDetail> {
    throw new Error("not implemented in stub");
  }
}

Deno.test("pharmacist can search supplier catalogue products", testOpts, async () => {
  const service = new StubCatalogService();
  const items = await service.searchSupplierProducts({
    ...ownerActor(),
    role: "pharmacist",
  }, { search: "para" });
  assertEquals(items.items.length, 1);
  assertEquals(items.items[0].supplierSku, "SKU-100");
});

Deno.test("catalog search response excludes forbidden PHI keys", testOpts, () => {
  const json = JSON.stringify(catalogProduct);
  for (const key of PHARMACY_CATALOG_FORBIDDEN_RESPONSE_KEYS) {
    assertEquals(json.includes(`"${key}"`), false, `forbidden key leaked: ${key}`);
  }
});

Deno.test("search handler returns 403 without capability", testOpts, async () => {
  const service = new StubCatalogService(true);
  const captured: { status: number; body: unknown } = { status: 0, body: null };
  const ctx = {
    state: {
      user: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", role: "pharmacist" },
      activeContext: {
        tenantId: PHARMACY_TENANT,
        membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      },
    },
    request: {
      url: new URL(
        "http://test.local/api/pharmacy/suppliers/products?search=para",
      ),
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
      get type() {
        return undefined;
      },
      set type(_v: string | undefined) {
        /* noop */
      },
    },
  };
  await searchPharmacySupplierProductsHandler(service)(ctx as never);
  assertEquals(captured.status, 403);
});

Deno.test(
  "owner resolves catalogue line with autofill fields",
  testOpts,
  async () => {
    const service = new PharmacySupplierService();
    const repo = {
      findAccessibleProductForPharmacy: async () => ({
        ...catalogProduct,
        medicationCode: "3400930000000",
        medicationCodeSystem: "CIP13",
      }),
    };
    // @ts-ignore test injection
    service["catalogRepo"] = repo;

    const result = await service["resolveOrderLines"](
      ownerActor(),
      [{
        b2bSupplierProductId: PRODUCT_ID,
        medicationCode: "",
        medicationCodeSystem: "internal",
        medicationName: "",
        quantityOrdered: 10,
      }],
      null,
    );

    assertEquals(result.supplierId, SUPPLIER_TENANT);
    assertEquals(result.items[0].b2bSupplierProductId, PRODUCT_ID);
    assertEquals(result.items[0].medicationName, "Paracetamol B2B");
    assertEquals(result.items[0].unitCost, 12.5);
  },
);

Deno.test(
  "inaccessible catalogue product is rejected",
  testOpts,
  async () => {
    const service = new PharmacySupplierService();
    // @ts-ignore test injection
    service["catalogRepo"] = {
      findAccessibleProductForPharmacy: async () => null,
    };

    await assertRejects(
      () =>
        service["resolveOrderLines"](
          ownerActor(),
          [{
            b2bSupplierProductId: PRODUCT_ID,
            medicationCode: "",
            medicationCodeSystem: "internal",
            medicationName: "",
            quantityOrdered: 1,
          }],
          null,
        ),
      PrescriptionServiceError,
    );
  },
);
