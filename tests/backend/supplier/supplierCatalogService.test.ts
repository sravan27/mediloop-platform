// deno-lint-ignore-file no-explicit-any

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { SupplierCatalogService } from "../../../backend/modules/supplier/services/supplierCatalogService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { SupplierActor } from "../../../backend/modules/supplier/types/supplierActor.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const SUPPLIER = "22222222-2222-4222-8222-222222222222";
const PRODUCT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const admin: SupplierActor = {
  userId: "user-1",
  role: "supplier_admin",
  supplierTenantId: SUPPLIER,
  membershipId: "mem-1",
};

const staff: SupplierActor = {
  ...admin,
  role: "supplier_staff",
};

const productRow = {
  id: PRODUCT_ID,
  supplierTenantId: SUPPLIER,
  medicationCatalogId: null,
  supplierSku: "SKU-1",
  displayName: "Paracetamol box",
  description: null,
  unitPrice: "12.5000",
  currency: "EUR",
  minimumOrderQuantity: 1,
  packSize: 24,
  availabilityStatus: "available" as const,
  regulatoryType: "otc" as const,
  visibility: "b2b_supplier_catalogue" as const,
  status: "draft" as const,
  createdAt: "2026-05-10T12:00:00.000Z",
  updatedAt: "2026-05-10T12:00:00.000Z",
};

Deno.test("admin can create product with audit", testOpts, async () => {
  const auditPurposes: string[] = [];
  const service = new SupplierCatalogService(
    {
      create: () => Promise.resolve(productRow),
    } as any,
    {
      findByTenantId: () =>
        Promise.resolve({
          tenantId: SUPPLIER,
          legalName: "W",
          tradingName: null,
          status: "active",
          createdAt: "",
          updatedAt: "",
        }),
    } as any,
    async (entry) => {
      auditPurposes.push(entry.purpose);
    },
    async (fn) => fn({ query: async () => ({ rows: [] }) } as never),
  );

  const result = await service.createProduct(admin, {
    supplierSku: "SKU-1",
    displayName: "Paracetamol box",
    unitPrice: 12.5,
    regulatoryType: "otc",
  });
  assertEquals(result.supplierSku, "SKU-1");
  assertEquals(auditPurposes, ["supplier.catalog_product_created"]);
  assertEquals(result.visibility, "b2b_supplier_catalogue");
});

Deno.test("staff cannot create (catalog.manage)", testOpts, async () => {
  const service = new SupplierCatalogService();
  try {
    await service.createProduct(staff, {
      supplierSku: "x",
      displayName: "y",
      unitPrice: 1,
      regulatoryType: "otc",
    });
    throw new Error("expected forbidden");
  } catch (e) {
    assert(e instanceof PrescriptionServiceError);
    assertEquals((e as PrescriptionServiceError).code, "missing_supplier_capability");
  }
});

Deno.test("staff can list products", testOpts, async () => {
  const service = new SupplierCatalogService(
    {
      listForSupplier: () => Promise.resolve([productRow]),
    } as any,
    {
      findByTenantId: () =>
        Promise.resolve({
          tenantId: SUPPLIER,
          legalName: "W",
          tradingName: null,
          status: "active",
          createdAt: "",
          updatedAt: "",
        }),
    } as any,
  );
  const { items } = await service.listProducts(staff);
  assertEquals(items.length, 1);
  assertEquals(items[0].productId, PRODUCT_ID);
  assertEquals(Object.hasOwn(items[0], "supplierTenantId"), false);
});

Deno.test("other supplier product not found", testOpts, async () => {
  const service = new SupplierCatalogService(
    {
      findByIdForSupplier: () => Promise.resolve(null),
    } as any,
    {
      findByTenantId: () =>
        Promise.resolve({
          tenantId: SUPPLIER,
          legalName: "W",
          tradingName: null,
          status: "active",
          createdAt: "",
          updatedAt: "",
        }),
    } as any,
  );
  try {
    await service.getProduct(admin, PRODUCT_ID);
    throw new Error("expected not found");
  } catch (e) {
    assert(e instanceof PrescriptionServiceError);
    assertEquals((e as PrescriptionServiceError).code, "supplier_product_not_found");
  }
});

Deno.test("create rejects marketplace publish on Rx", testOpts, async () => {
  const service = new SupplierCatalogService(
    {} as any,
    {
      findByTenantId: () =>
        Promise.resolve({
          tenantId: SUPPLIER,
          legalName: "W",
          tradingName: null,
          status: "active",
          createdAt: "",
          updatedAt: "",
        }),
    } as any,
  );
  try {
    await service.createProduct(admin, {
      supplierSku: "RX-1",
      displayName: "Rx item",
      unitPrice: 10,
      regulatoryType: "prescription_required",
      marketplaceVisible: true,
    });
    throw new Error("expected bad request");
  } catch (e) {
    assert(e instanceof PrescriptionServiceError);
    assertEquals(
      (e as PrescriptionServiceError).code,
      "marketplace_publish_forbidden",
    );
  }
});
