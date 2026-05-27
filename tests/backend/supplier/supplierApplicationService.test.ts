import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { SupplierApplicationService } from "../../../backend/modules/supplier/services/supplierApplicationService.ts";
import type { SupplierApplication } from "../../../backend/modules/supplier/types/supplierApplication.ts";

const base: SupplierApplication = {
  id: "11111111-1111-4111-8111-111111111111",
  companyName: "Acme",
  legalName: "Acme SARL",
  contactName: "Jane",
  contactEmail: "jane@example.com",
  contactPhone: "+352123456",
  businessRegistrationNumber: null,
  vatNumber: null,
  country: "Luxembourg",
  addressJson: null,
  productCategories: ["otc"],
  message: null,
  status: "submitted",
  reviewedByUserId: null,
  reviewedAt: null,
  reviewNote: null,
  createdSupplierTenantId: null,
  pendingAdminInviteEmail: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

Deno.test("submit creates submitted record", async () => {
  const service = new SupplierApplicationService({
    create: async () => ({ ...base }),
  } as never, {} as never);
  const row = await service.submit({
    companyName: "Acme",
    legalName: "Acme SARL",
    contactName: "Jane",
    contactEmail: "jane@example.com",
    contactPhone: "+352123456",
    country: "Luxembourg",
  });
  assertEquals(row.status, "submitted");
});

Deno.test("duplicate handling maps to conflict", async () => {
  const service = new SupplierApplicationService({
    create: async () => {
      throw new Error("uq_supplier_applications_company_email_open");
    },
  } as never, {} as never);
  await assertRejects(
    () =>
      service.submit({
        companyName: "Acme",
        legalName: "Acme SARL",
        contactName: "Jane",
        contactEmail: "jane@example.com",
        contactPhone: "+352123456",
        country: "Luxembourg",
      }),
    Error,
    "active supplier application already exists",
  );
});

Deno.test("create tenant only after approved", async () => {
  const service = new SupplierApplicationService({
    findById: async () => ({ ...base, status: "under_review" }),
  } as never, {
    ensureSupplierTenant: async () => ({
      tenantId: "x",
      pendingAdminInviteEmail: null,
    }),
  });
  await assertRejects(
    () => service.createTenant(base.id, "sa-1"),
    Error,
    "only be created after approval",
  );
});

Deno.test("create tenant idempotent when already tenant_created", async () => {
  const service = new SupplierApplicationService({
    findById: async () => ({ ...base, status: "tenant_created", createdSupplierTenantId: "tenant-1" }),
  } as never, {
    ensureSupplierTenant: async () => {
      throw new Error("must not be called");
    },
  });
  const row = await service.createTenant(base.id, "sa-1");
  assertEquals(row.createdSupplierTenantId, "tenant-1");
});

Deno.test("create tenant resumes provisioning with claimed tenant id", async () => {
  let provisionedTenantId: string | null = null;
  const service = new SupplierApplicationService({
    findById: async () => ({
      ...base,
      status: "approved",
      createdSupplierTenantId: "tenant-claimed",
    }),
    claimSupplierTenantId: async () => null,
    markTenantCreated: async () => ({
      ...base,
      status: "tenant_created",
      createdSupplierTenantId: "tenant-claimed",
    }),
  } as never, {
    ensureSupplierTenant: async (input) => {
      provisionedTenantId = input.tenantId;
      return { tenantId: input.tenantId, pendingAdminInviteEmail: null };
    },
  });
  const row = await service.createTenant(base.id, "sa-1");
  assertEquals(provisionedTenantId, "tenant-claimed");
  assertEquals(row.status, "tenant_created");
});
