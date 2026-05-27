import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { Context } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { createSupplierApplicationHandlers } from "../../../backend/modules/supplier/routes/supplierApplications.ts";

const base = {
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
  productCategories: null,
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

function ctxFactory(user?: { id: string; role: string }) {
  const captured: { status: number; body: unknown } = { status: 200, body: null };
  const ctx = {
    params: { id: base.id },
    state: { user },
    request: {
      ip: "127.0.0.1",
      body: () => ({ value: Promise.resolve({ reviewNote: "ok" }) }),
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
  return { ctx: ctx as unknown as Context, captured };
}

Deno.test("non-superadmin cannot review", async () => {
  const handlers = createSupplierApplicationHandlers({
    transitionReview: async () => base,
  } as never);
  const { ctx, captured } = ctxFactory({ id: "u1", role: "pharmacist" });
  await handlers.transition("approved")(ctx);
  assertEquals(captured.status, 403);
});

Deno.test("approve changes status", async () => {
  const handlers = createSupplierApplicationHandlers({
    transitionReview: async () => ({ ...base, status: "approved" }),
  } as never);
  const { ctx, captured } = ctxFactory({ id: "u1", role: "superadmin" });
  await handlers.transition("approved")(ctx);
  assertEquals((captured.body as { item: { status: string } }).item.status, "approved");
});

Deno.test("reject changes status", async () => {
  const handlers = createSupplierApplicationHandlers({
    transitionReview: async () => ({ ...base, status: "rejected" }),
  } as never);
  const { ctx, captured } = ctxFactory({ id: "u1", role: "superadmin" });
  await handlers.transition("rejected")(ctx);
  assertEquals((captured.body as { item: { status: string } }).item.status, "rejected");
});
