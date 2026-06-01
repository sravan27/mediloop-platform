/**
 * Frontend PR 2 — handler-level tests for
 *
 *   GET /api/orders/:orderId/status
 *
 * SELECT-only endpoint that returns a slim status timeline view of a
 * pharmacy order. Visibility:
 *   - pharmacist / pharmacy_owner in the order's `pharmacyTenantId`
 *   - patient whose `userId == order.patientId`
 *   - superadmin (platform read)
 *
 * Anyone else gets the existence-hiding 404 (matches the rest of the
 * prescriptions module's visibility convention).
 *
 * The handler reads through `pharmacyOrderRepository.findById` at the
 * module level; we stub that method on the cached singleton, exactly
 * like the PR 1 active-plan-for-item handler tests.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { getOrderStatusHandler } from "../../../backend/modules/prescriptions/routes/pharmacyOrders.ts";
import { pharmacyOrderRepository } from "../../../backend/modules/prescriptions/repositories/pharmacyOrderRepository.ts";
import { deliveryRepository } from "../../../backend/modules/prescriptions/repositories/deliveryRepository.ts";
import type { PharmacyOrder } from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const ORDER_ID = "ee555555-eeee-4eee-8eee-eeeeeeeeeeee";
const PHARMACY_TENANT = "66666666-6666-4666-8666-666666666666";
const OTHER_TENANT = "77777777-7777-4777-8777-777777777777";
const PHARMACIST_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PHARMACIST_MEMBERSHIP = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_PATIENT_ID = "33333333-3333-4333-8333-333333333333";

interface CapturedResponse {
  status: number;
  body: unknown;
  type?: string;
}

function fabricate(opts: {
  user?: { id: string; role: string } | null;
  activeContext?:
    | { tenantId: string; membershipId: string; tenantRole?: string }
    | null;
  params?: Record<string, string>;
} = {}) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: PHARMACIST_ID,
        role: "pharmacist",
      },
      activeContext: opts.activeContext === null
        ? undefined
        : opts.activeContext ?? {
          tenantId: PHARMACY_TENANT,
          membershipId: PHARMACIST_MEMBERSHIP,
          tenantRole: "pharmacist",
        },
    },
    params: opts.params ?? { orderId: ORDER_ID },
    request: {
      ip: "127.0.0.1",
      headers: new Headers(),
    },
    response: {
      headers: responseHeaders,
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
      set type(v: string | undefined) {
        captured.type = v;
      },
    },
  };
  return { ctx, captured };
}

function fakeOrder(overrides: Partial<PharmacyOrder> = {}): PharmacyOrder {
  return {
    id: ORDER_ID,
    prescriptionId: "11111111-1111-4111-8111-111111111111",
    refillRequestId: null,
    pharmacyTenantId: PHARMACY_TENANT,
    createdByMembershipId: PHARMACIST_MEMBERSHIP,
    patientId: PATIENT_ID,
    status: "awaiting_payment",
    partialOrderReason: null,
    paymentId: null,
    totalAmount: 4250,
    reimbursedAmount: 1000,
    patientDueAmount: 3250,
    currencyCode: "EUR",
    assembledAt: "2026-05-13T04:00:00.000Z",
    assembledByMembershipId: PHARMACIST_MEMBERSHIP,
    lockedForPaymentAt: "2026-05-13T05:00:00.000Z",
    lockedByMembershipId: PHARMACIST_MEMBERSHIP,
    createdAt: "2026-05-13T03:00:00.000Z",
    updatedAt: "2026-05-13T05:00:00.000Z",
    paidAt: null,
    cancelledAt: null,
    cancellationReason: null,
    ...overrides,
  };
}

function withStub<T>(
  stub: (id: string) => Promise<PharmacyOrder | null>,
  body: () => Promise<T>,
): Promise<T> {
  const orig = pharmacyOrderRepository.findById.bind(pharmacyOrderRepository);
  const origDelivery = deliveryRepository.findIdByOrderId.bind(
    deliveryRepository,
  );
  (pharmacyOrderRepository as unknown as {
    findById: (id: string) => Promise<PharmacyOrder | null>;
  }).findById = stub;
  (deliveryRepository as unknown as {
    findIdByOrderId: (orderId: string) => Promise<string | null>;
  }).findIdByOrderId = () => Promise.resolve(null);
  return body().finally(() => {
    (pharmacyOrderRepository as unknown as {
      findById: (id: string) => Promise<PharmacyOrder | null>;
    }).findById = orig;
    (deliveryRepository as unknown as {
      findIdByOrderId: (orderId: string) => Promise<string | null>;
    }).findIdByOrderId = origDelivery;
  });
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "order-status — 401 when no user on ctx.state",
  async fn() {
    const { ctx, captured } = fabricate({ user: null });
    await getOrderStatusHandler()(ctx as never);
    assertEquals(captured.status, 401);
  },
});

// ---------------------------------------------------------------------------
// Pharmacist happy path + slim payload contract
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "order-status — pharmacist of the right tenant: 200 + slim view (no amounts, no items)",
  async fn() {
    await withStub(
      (_id) => Promise.resolve(fakeOrder()),
      async () => {
        const { ctx, captured } = fabricate();
        await getOrderStatusHandler()(ctx as never);
        assertEquals(captured.status, 200);
        const body = captured.body as { order: Record<string, unknown> };

        // Slim status view fields that MUST be present:
        assertEquals(body.order.id, ORDER_ID);
        assertEquals(body.order.status, "awaiting_payment");
        assertEquals(body.order.pharmacyTenantId, PHARMACY_TENANT);
        assertEquals(body.order.patientId, PATIENT_ID);
        assertEquals(body.order.lockedForPaymentAt, "2026-05-13T05:00:00.000Z");
        assertEquals(body.order.assembledAt, "2026-05-13T04:00:00.000Z");

        // Amount + item fields that MUST NOT leak through this endpoint:
        // payment-info has a richer route for those.
        const keys = Object.keys(body.order);
        for (const k of [
          "totalAmount",
          "reimbursedAmount",
          "patientDueAmount",
          "currencyCode",
          "paymentId",
          "items",
        ]) {
          if (keys.includes(k)) {
            throw new Error(
              `order-status view leaked sensitive field: ${k}`,
            );
          }
        }
      },
    );
  },
});

// ---------------------------------------------------------------------------
// Patient happy path
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "order-status — patient who owns the order: 200",
  async fn() {
    await withStub(
      (_id) => Promise.resolve(fakeOrder()),
      async () => {
        const { ctx, captured } = fabricate({
          user: { id: PATIENT_ID, role: "patient" },
          activeContext: {
            tenantId: "personal-health-tenant",
            membershipId: "personal-health-membership",
            tenantRole: "patient",
          },
        });
        await getOrderStatusHandler()(ctx as never);
        assertEquals(captured.status, 200);
        const body = captured.body as { order: { id: string } };
        assertEquals(body.order.id, ORDER_ID);
      },
    );
  },
});

// ---------------------------------------------------------------------------
// Existence-hiding for the wrong pharmacy tenant
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "order-status — pharmacist in a different tenant: 404 (no leak)",
  async fn() {
    await withStub(
      (_id) =>
        Promise.resolve(fakeOrder({ pharmacyTenantId: OTHER_TENANT })),
      async () => {
        const { ctx, captured } = fabricate();
        await getOrderStatusHandler()(ctx as never);
        assertEquals(captured.status, 404);
        const body = captured.body as { code: string };
        assertEquals(body.code, "order_not_found");
      },
    );
  },
});

// ---------------------------------------------------------------------------
// Patient that doesn't own the order
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "order-status — patient who does NOT own the order: 404",
  async fn() {
    await withStub(
      (_id) => Promise.resolve(fakeOrder()),
      async () => {
        const { ctx, captured } = fabricate({
          user: { id: OTHER_PATIENT_ID, role: "patient" },
          activeContext: {
            tenantId: "personal-health-tenant",
            membershipId: "personal-health-membership",
            tenantRole: "patient",
          },
        });
        await getOrderStatusHandler()(ctx as never);
        assertEquals(captured.status, 404);
      },
    );
  },
});

// ---------------------------------------------------------------------------
// Order doesn't exist
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "order-status — order doesn't exist: 404",
  async fn() {
    await withStub(
      (_id) => Promise.resolve(null),
      async () => {
        const { ctx, captured } = fabricate();
        await getOrderStatusHandler()(ctx as never);
        assertEquals(captured.status, 404);
      },
    );
  },
});

// ---------------------------------------------------------------------------
// Superadmin override
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "order-status — superadmin can read any order",
  async fn() {
    await withStub(
      (_id) =>
        Promise.resolve(fakeOrder({ pharmacyTenantId: OTHER_TENANT })),
      async () => {
        const { ctx, captured } = fabricate({
          user: { id: "00000000-0000-4000-8000-000000000000", role: "superadmin" },
          activeContext: {
            tenantId: "platform",
            membershipId: "platform-membership",
            tenantRole: "superadmin",
          },
        });
        await getOrderStatusHandler()(ctx as never);
        assertEquals(captured.status, 200);
      },
    );
  },
});
