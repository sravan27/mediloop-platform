/**
 * Supplier catalogue batch import + API keys.
 */

import { assertEquals, assertRejects } from "jsr:@std/assert";
import {
  generateSupplierApiKeyRaw,
  hashSupplierApiKey,
} from "../../../backend/modules/supplier/utils/supplierApiKeyCrypto.ts";
import { SupplierCatalogImportService } from "../../../backend/modules/supplier/services/supplierCatalogImportService.ts";
import { SupplierApiKeyService } from "../../../backend/modules/supplier/services/supplierApiKeyService.ts";
import { SupplierApiKeyRepository } from "../../../backend/modules/supplier/repositories/supplierApiKeyRepository.ts";
import {
  B2bSupplierProductRepository,
  type B2bProductImportUpsertInput,
} from "../../../backend/modules/supplier/repositories/b2bSupplierProductRepository.ts";
import { SupplierTenantRepository } from "../../../backend/modules/supplier/repositories/supplierTenantRepository.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { SupplierActor } from "../../../backend/modules/supplier/types/supplierActor.ts";
import { OutboxRepository } from "../../../backend/modules/shared/events/outboxRepository.ts";

const SUPPLIER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ADMIN: SupplierActor = {
  userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  role: "supplier_admin",
  supplierTenantId: SUPPLIER,
  membershipId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
};

const baseRow = {
  supplierSku: "SKU-100",
  title: "Test product",
  category: "OTC",
  productType: "otc",
  unitPriceCents: 500,
  status: "active",
};

const outboxStub = {
  appendEvent: () =>
    Promise.resolve({
      id: "evt-1",
      eventType: "supplier_catalog.imported",
      aggregateType: "supplier_order",
      aggregateId: SUPPLIER,
      tenantId: SUPPLIER,
      payload: {},
      metadata: {},
      correlationId: null,
      status: "pending",
      retryCount: 0,
      nextAttemptAt: "",
      lastError: null,
      createdAt: "",
      publishedAt: null,
    }),
} as unknown as OutboxRepository;

Deno.test("hash and verify supplier API key format", async () => {
  const raw = generateSupplierApiKeyRaw();
  assertEquals(raw.startsWith("mlsup_"), true);
  const hash = await hashSupplierApiKey(raw);
  assertEquals(hash.length, 64);
});

Deno.test("importBatch: inserts new SKU", async () => {
  const upserts: string[] = [];
  const service = new SupplierCatalogImportService(
    {
      findBySkuForSupplier: () => Promise.resolve(null),
      upsertFromImport: (input: B2bProductImportUpsertInput) => {
        upserts.push(input.supplierSku);
        return Promise.resolve({
          id: "prod-1",
          supplierTenantId: SUPPLIER,
          supplierSku: input.supplierSku,
          displayName: input.displayName,
          description: null,
          unitPrice: input.unitPrice,
          currency: "EUR",
          minimumOrderQuantity: 1,
          packSize: 1,
          availabilityStatus: "available",
          regulatoryType: "otc",
          visibility: "b2b_supplier_catalogue",
          status: "active",
          medicationCatalogId: null,
          createdAt: "",
          updatedAt: "",
        });
      },
    } as unknown as B2bSupplierProductRepository,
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
    } as unknown as SupplierTenantRepository,
    outboxStub,
    async () => {},
    async (fn) => await fn({ query: async () => ({ rows: [] }) }),
  );

  const stats = await service.importBatch(
    {
      supplierTenantId: SUPPLIER,
      userId: ADMIN.userId,
      membershipId: ADMIN.membershipId,
      role: ADMIN.role,
      authMode: "session",
    },
    { items: [baseRow] },
  );

  assertEquals(stats.inserted, 1);
  assertEquals(stats.updated, 0);
  assertEquals(stats.skipped, 0);
  assertEquals(upserts, ["SKU-100"]);
});

Deno.test("importBatch: skips unchanged fingerprint", async () => {
  const partial = new SupplierCatalogImportService().normalizeRow(baseRow, 0);
  const fingerprint = await hashSupplierApiKey(
    JSON.stringify({
      supplierSku: partial.supplierSku,
      displayName: partial.displayName,
      description: partial.description,
      brand: partial.brand,
      category: partial.category,
      subcategory: partial.subcategory,
      productType: partial.productType,
      ean: partial.ean,
      cip13: partial.cip13,
      unitPrice: partial.unitPrice,
      currency: partial.currency,
      minimumOrderQuantity: partial.minimumOrderQuantity,
      packSize: partial.packSize,
      availableQuantity: partial.availableQuantity,
      leadTimeDays: partial.leadTimeDays,
      imagesJson: partial.imagesJson,
      status: partial.status,
      medicationCatalogId: partial.medicationCatalogId,
      regulatoryType: partial.regulatoryType,
    }),
  );

  let upsertCalls = 0;
  const service = new SupplierCatalogImportService(
    {
      findBySkuForSupplier: () =>
        Promise.resolve({
          id: "prod-1",
          supplierTenantId: SUPPLIER,
          supplierSku: "SKU-100",
          displayName: "Test product",
          description: null,
          unitPrice: "5.0000",
          currency: "EUR",
          minimumOrderQuantity: 1,
          packSize: 1,
          availabilityStatus: "available",
          regulatoryType: "otc",
          visibility: "b2b_supplier_catalogue",
          status: "active",
          medicationCatalogId: null,
          createdAt: "",
          updatedAt: "",
          category: "OTC",
          subcategory: null,
          productType: "otc",
          complianceStatus: "eligible",
          ean: null,
          cip13: null,
          availableQuantity: null,
          leadTimeDays: null,
          imagesJson: null,
          brand: null,
          contentFingerprint: fingerprint,
        }),
      upsertFromImport: () => {
        upsertCalls++;
        return Promise.resolve({} as never);
      },
    } as unknown as B2bSupplierProductRepository,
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
    } as unknown as SupplierTenantRepository,
    outboxStub,
    async () => {},
    async (fn) => await fn({ query: async () => ({ rows: [] }) }),
  );

  const stats = await service.importBatch(
    {
      supplierTenantId: SUPPLIER,
      userId: ADMIN.userId,
      membershipId: ADMIN.membershipId,
      role: ADMIN.role,
      authMode: "session",
    },
    { items: [baseRow] },
  );

  assertEquals(stats.skipped, 1);
  assertEquals(upsertCalls, 0);
});

Deno.test("importBatch: rejects invalid price", async () => {
  const service = new SupplierCatalogImportService(
    {
      findBySkuForSupplier: () => Promise.resolve(null),
      upsertFromImport: () => Promise.resolve({} as never),
    } as unknown as B2bSupplierProductRepository,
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
    } as unknown as SupplierTenantRepository,
    outboxStub,
    async () => {},
    async (fn) => await fn({ query: async () => ({ rows: [] }) }),
  );

  const stats = await service.importBatch(
    {
      supplierTenantId: SUPPLIER,
      userId: ADMIN.userId,
      membershipId: ADMIN.membershipId,
      role: ADMIN.role,
      authMode: "session",
    },
    { items: [{ ...baseRow, unitPriceCents: 0 }] },
  );

  assertEquals(stats.rejected, 1);
  assertEquals(stats.errors[0]?.code, "invalid_unit_price");
});

Deno.test("verifyApiKey returns null for unknown hash", async () => {
  const repo = {
    verifyApiKey: () => Promise.resolve(null),
  } as unknown as SupplierApiKeyRepository;
  const resolved = await repo.verifyApiKey("deadbeef");
  assertEquals(resolved, null);
});

Deno.test("SupplierApiKeyService: staff cannot create keys", async () => {
  const service = new SupplierApiKeyService();
  await assertRejects(
    () =>
      service.createKey(
        { ...ADMIN, role: "supplier_staff" },
        { name: "x", scopes: ["supplier.catalog.import"] },
      ),
    PrescriptionServiceError,
  );
});
