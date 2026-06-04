// deno-lint-ignore-file no-explicit-any

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  createSupplierProductHandler,
  listSupplierProductsHandler,
} from "../../../backend/modules/supplier/routes/supplierProducts.ts";
import { SupplierCatalogService } from "../../../backend/modules/supplier/services/supplierCatalogService.ts";
import { SUPPLIER_PRODUCT_FORBIDDEN_RESPONSE_KEYS } from "../../../backend/modules/supplier/types/b2bSupplierProduct.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const SUPPLIER = "22222222-2222-4222-8222-222222222222";
const MEMBERSHIP = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
function fabricate(opts: {
  role?: string;
  tenantRole?: string;
  method?: string;
} = {}) {
  const captured = { status: 0, body: null as unknown, type: "" };
  const url = new URL("http://test.local/api/supplier/products");
  const ctx = {
    state: {
      user: { id: "user-1", role: opts.role ?? "supplier_admin" },
      activeContext: {
        tenantId: SUPPLIER,
        membershipId: MEMBERSHIP,
        tenantRole: opts.tenantRole ?? "supplier_admin",
      },
    },
    params: {},
    request: {
      url,
      hasBody: opts.method === "POST",
      body: () => ({
        value: Promise.resolve({
          supplierSku: "SKU-1",
          displayName: "Test",
          unitPrice: 9.99,
          regulatoryType: "otc",
        }),
      }),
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
        return captured.type;
      },
      set type(v: string) {
        captured.type = v;
      },
    },
  };
  return { ctx, captured };
}

const product = {
  productId: "prod-1",
  supplierSku: "SKU-1",
  displayName: "Test product",
  description: null,
  unitPrice: "9.9900",
  currency: "EUR",
  minimumOrderQuantity: 1,
  packSize: 1,
  availableQuantity: null,
  availabilityStatus: "available" as const,
  regulatoryType: "otc" as const,
  status: "draft" as const,
  medicationCatalogId: null,
  visibility: "b2b_supplier_catalogue" as const,
  createdAt: "2026-05-10T12:00:00.000Z",
  updatedAt: "2026-05-10T12:00:00.000Z",
};

class StubCatalog extends SupplierCatalogService {
  constructor() {
    super({} as any, {} as any);
  }
  override async listProducts() {
    return { items: [product] };
  }
  override async createProduct() {
    return product;
  }
}

Deno.test("supplier_admin can list products", testOpts, async () => {
  const { ctx, captured } = fabricate();
  await listSupplierProductsHandler(new StubCatalog())(ctx as never);
  assertEquals(captured.status, 200);
  const json = JSON.stringify(captured.body);
  for (const key of SUPPLIER_PRODUCT_FORBIDDEN_RESPONSE_KEYS) {
    assertEquals(json.includes(key), false);
  }
});

Deno.test("pharmacist blocked from supplier products", testOpts, async () => {
  const { ctx, captured } = fabricate({
    role: "pharmacist",
    tenantRole: "pharmacist",
  });
  await listSupplierProductsHandler(new StubCatalog())(ctx as never);
  assertEquals(captured.status, 403);
});

Deno.test("supplier_admin can create product", testOpts, async () => {
  const { ctx, captured } = fabricate({ method: "POST" });
  await createSupplierProductHandler(new StubCatalog())(ctx as never);
  assertEquals(captured.status, 201);
});
