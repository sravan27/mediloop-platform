import { assertEquals, assertRejects } from "jsr:@std/assert";
import { SupplierApiKeyService } from "../../../backend/modules/supplier/services/supplierApiKeyService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { SupplierActor } from "../../../backend/modules/supplier/types/supplierActor.ts";
import type { SupplierApiKeyRecord } from "../../../backend/modules/supplier/types/supplierApiKey.ts";

const SUPPLIER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SUPPLIER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ADMIN_A: SupplierActor = {
  userId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  role: "supplier_admin",
  supplierTenantId: SUPPLIER_A,
  membershipId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
};
const STAFF_A: SupplierActor = { ...ADMIN_A, role: "supplier_staff" };

class InMemoryRepo {
  private rows = new Map<string, SupplierApiKeyRecord>();
  private seq = 1;

  async listForSupplier(supplierTenantId: string) {
    return [...this.rows.values()].filter((r) => r.supplierTenantId === supplierTenantId);
  }

  async create(input: {
    supplierTenantId: string;
    name: string;
    keyPrefix: string;
    apiKeyHash: string;
    scopes: SupplierApiKeyRecord["scopes"];
    createdByUserId: string | null;
  }) {
    const id = `00000000-0000-4000-8000-${String(this.seq++).padStart(12, "0")}`;
    const row: SupplierApiKeyRecord = {
      id,
      supplierTenantId: input.supplierTenantId,
      name: input.name,
      keyPrefix: input.keyPrefix,
      maskedKey: `${input.keyPrefix}****`,
      scopes: input.scopes,
      status: "active",
      revokedAt: null,
      lastUsedAt: null,
      createdByUserId: input.createdByUserId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.rows.set(id, row);
    return row;
  }

  async revoke(keyId: string, supplierTenantId: string) {
    const row = this.rows.get(keyId);
    if (!row || row.supplierTenantId !== supplierTenantId || row.status !== "active") {
      return null;
    }
    const revoked: SupplierApiKeyRecord = {
      ...row,
      status: "revoked",
      revokedAt: new Date().toISOString(),
    };
    this.rows.set(keyId, revoked);
    return revoked;
  }
}

function makeService(repo = new InMemoryRepo()) {
  return {
    service: new SupplierApiKeyService(
      repo as never,
      {
        findByTenantId: async (id: string) => ({
          tenantId: id,
          legalName: "Supplier",
          tradingName: null,
          status: "active",
          createdAt: "",
          updatedAt: "",
        }),
      } as never,
      async () => {},
    ),
    repo,
  };
}

Deno.test("supplier_admin can create key and raw is returned once", async () => {
  const { service } = makeService();
  const res = await service.createKey(ADMIN_A, {
    name: "Import bot",
    scopes: ["supplier.catalog.import"],
  });
  assertEquals(res.key.status, "active");
  assertEquals(res.apiKey.startsWith("mlsup_"), true);
});

Deno.test("list keys returns masked metadata only", async () => {
  const { service } = makeService();
  await service.createKey(ADMIN_A, {
    name: "Import bot",
    scopes: ["supplier.catalog.import"],
  });
  const list = await service.listKeys(ADMIN_A);
  assertEquals(list.items.length, 1);
  assertEquals(list.items[0]?.maskedKey.endsWith("****"), true);
  assertEquals((list.items[0] as unknown as { apiKey?: string }).apiKey, undefined);
});

Deno.test("supplier_admin can revoke own key", async () => {
  const { service } = makeService();
  const created = await service.createKey(ADMIN_A, {
    name: "Import bot",
    scopes: ["supplier.catalog.import"],
  });
  const revoked = await service.revokeKey(ADMIN_A, created.key.id);
  assertEquals(revoked.status, "revoked");
});

Deno.test("supplier_staff can view but cannot create/revoke", async () => {
  const { service } = makeService();
  await service.listKeys(STAFF_A);
  await assertRejects(
    () =>
      service.createKey(STAFF_A, {
        name: "Denied",
        scopes: ["supplier.catalog.import"],
      }),
    PrescriptionServiceError,
  );
  await assertRejects(
    () => service.revokeKey(STAFF_A, "00000000-0000-4000-8000-000000000001"),
    PrescriptionServiceError,
  );
});

Deno.test("wrong supplier tenant cannot revoke", async () => {
  const { service } = makeService();
  const created = await service.createKey(ADMIN_A, {
    name: "Import bot",
    scopes: ["supplier.catalog.import"],
  });
  const adminB: SupplierActor = { ...ADMIN_A, supplierTenantId: SUPPLIER_B };
  await assertRejects(
    () => service.revokeKey(adminB, created.key.id),
    PrescriptionServiceError,
  );
});

