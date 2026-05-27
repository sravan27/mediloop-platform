/**
 * Supplier order read routes — Track A P1 handler tests.
 */

// deno-lint-ignore-file no-explicit-any

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  acknowledgeSupplierOrderHandler,
  getSupplierOrderHandler,
  listSupplierOrdersHandler,
  shipSupplierOrderHandler,
} from "../../../backend/modules/supplier/routes/supplierOrders.ts";
import {
  SupplierOrderFulfillmentService,
} from "../../../backend/modules/supplier/services/supplierOrderFulfillmentService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import {
  SupplierOrderViewService,
} from "../../../backend/modules/supplier/services/supplierOrderViewService.ts";
import type { SupplierActor } from "../../../backend/modules/supplier/types/supplierActor.ts";
import type {
  SanitizedSupplierOrderDetail,
  SanitizedSupplierOrderListItem,
} from "../../../backend/modules/supplier/types/supplierOrderViews.ts";
import { SUPPLIER_ORDER_FORBIDDEN_RESPONSE_KEYS } from "../../../backend/modules/supplier/types/supplierOrderViews.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const SUPPLIER_TENANT = "22222222-2222-4222-8222-222222222222";
const OTHER_SUPPLIER = "33333333-3333-4333-8333-333333333333";
const ORDER_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const MEMBERSHIP = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
function collectKeys(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object") return [];
  if (Array.isArray(value)) {
    return value.flatMap((v, i) => collectKeys(v, `${prefix}[${i}]`));
  }
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => {
    const path = prefix ? `${prefix}.${k}` : k;
    return [path, ...collectKeys(v, path)];
  });
}

function assertNoForbiddenKeys(body: unknown): void {
  const keys = collectKeys(body);
  for (const forbidden of SUPPLIER_ORDER_FORBIDDEN_RESPONSE_KEYS) {
    const hit = keys.find((k) =>
      k === forbidden || k.endsWith(`.${forbidden}`) ||
      k.split(".").pop() === forbidden
    );
    if (hit) {
      throw new Error(`Forbidden key in response: ${hit}`);
    }
  }
}

interface CtxOpts {
  user?: { id: string; role: string } | null;
  activeContext?: {
    tenantId: string;
    membershipId: string;
    tenantRole: string;
  } | null;
  params?: Record<string, string>;
}

function fabricate(opts: CtxOpts = {}) {
  const captured = { status: 0, body: null as unknown, type: "" };
  const path = opts.params?.orderId
    ? `/api/supplier/orders/${opts.params.orderId}`
    : "/api/supplier/orders";
  const url = new URL(`http://test.local${path}`);

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: "user-1",
        role: "supplier_admin",
      },
      activeContext: opts.activeContext === null
        ? undefined
        : opts.activeContext ?? {
          tenantId: SUPPLIER_TENANT,
          membershipId: MEMBERSHIP,
          tenantRole: "supplier_admin",
        },
    },
    params: opts.params ?? {},
    request: { url, headers: new Headers() },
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

const listItem: SanitizedSupplierOrderListItem = {
  supplierOrderId: ORDER_ID,
  status: "submitted",
  pharmacyDisplayName: "Pharmacy Centrale",
  buyerAccountCode: "PH-001",
  lineCount: 1,
  submittedAt: "2026-05-11T10:00:00.000Z",
  acknowledgedAt: null,
  shippedAt: null,
  shipmentCarrier: null,
  shipmentTrackingNumber: null,
  receivedAt: null,
  expectedDeliveryDate: null,
  createdAt: "2026-05-10T12:00:00.000Z",
  updatedAt: "2026-05-11T10:00:00.000Z",
};

const detail: SanitizedSupplierOrderDetail = {
  ...listItem,
  lineItems: [{
    orderItemId: "line-1",
    medicationName: "Paracetamol",
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP13",
    quantityOrdered: 10,
    quantityReceived: 0,
    quantityRemaining: 10,
  }],
};

class StubViewService extends SupplierOrderViewService {
  lastActor: SupplierActor | null = null;
  mode: "ok" | "not_found" | "inactive" | "wrong_supplier" = "ok";

  constructor() {
    super({} as any, {} as any, {} as any);
  }

  override async assertActiveSupplierWorkspace(actor: SupplierActor): Promise<void> {
    this.lastActor = actor;
    if (this.mode === "inactive") {
      throw PrescriptionServiceError.forbidden(
        "supplier_tenant_not_active",
        "Supplier workspace is suspended.",
      );
    }
  }

  override async listOrders(actor: SupplierActor) {
    await this.assertActiveSupplierWorkspace(actor);
    this.lastActor = actor;
    if (actor.supplierTenantId === OTHER_SUPPLIER) {
      return { items: [] };
    }
    return { items: [listItem] };
  }

  override async getOrder(actor: SupplierActor, orderId: string) {
    await this.assertActiveSupplierWorkspace(actor);
    this.lastActor = actor;
    if (this.mode === "not_found") {
      throw PrescriptionServiceError.notFound(
        "supplier_order_not_found",
        "Supplier order does not exist.",
      );
    }
    if (actor.supplierTenantId !== SUPPLIER_TENANT) {
      throw PrescriptionServiceError.notFound(
        "supplier_order_not_found",
        "Supplier order does not exist.",
      );
    }
    return { ...detail, supplierOrderId: orderId };
  }
}

Deno.test("supplier_admin can list orders", testOpts, async () => {
  const stub = new StubViewService();
  const { ctx, captured } = fabricate({
    activeContext: {
      tenantId: SUPPLIER_TENANT,
      membershipId: MEMBERSHIP,
      tenantRole: "supplier_admin",
    },
  });
  await listSupplierOrdersHandler(stub)(ctx as never);
  assertEquals(captured.status, 200);
  assertNoForbiddenKeys(captured.body);
  assertEquals(stub.lastActor?.supplierTenantId, SUPPLIER_TENANT);
});

Deno.test("supplier_staff can read order detail", testOpts, async () => {
  const stub = new StubViewService();
  const { ctx, captured } = fabricate({
    activeContext: {
      tenantId: SUPPLIER_TENANT,
      membershipId: MEMBERSHIP,
      tenantRole: "supplier_staff",
    },
    params: { orderId: ORDER_ID },
  });
  await getSupplierOrderHandler(stub)(ctx as never);
  assertEquals(captured.status, 200);
  assertNoForbiddenKeys(captured.body);
});

Deno.test("pharmacist cannot access supplier API", testOpts, async () => {
  const stub = new StubViewService();
  const { ctx, captured } = fabricate({
    user: { id: "user-1", role: "pharmacist" },
    activeContext: {
      tenantId: SUPPLIER_TENANT,
      membershipId: MEMBERSHIP,
      tenantRole: "pharmacist",
    },
  });
  await listSupplierOrdersHandler(stub)(ctx as never);
  assertEquals(captured.status, 403);
  assertEquals(stub.lastActor, null);
});

Deno.test("doctor cannot access supplier API", testOpts, async () => {
  const stub = new StubViewService();
  const { ctx, captured } = fabricate({
    user: { id: "user-1", role: "doctor" },
    activeContext: {
      tenantId: SUPPLIER_TENANT,
      membershipId: MEMBERSHIP,
      tenantRole: "doctor",
    },
  });
  await getSupplierOrderHandler(stub)(ctx as never);
  assertEquals(captured.status, 403);
});

Deno.test("inactive supplier tenant blocked at service", testOpts, async () => {
  const stub = new StubViewService();
  stub.mode = "inactive";
  const { ctx, captured } = fabricate();
  await listSupplierOrdersHandler(stub)(ctx as never);
  assertEquals(captured.status, 403);
  const body = captured.body as { code?: string };
  assertEquals(body.code, "supplier_tenant_not_active");
});

Deno.test("supplier cannot read another supplier order", testOpts, async () => {
  const stub = new StubViewService();
  const { ctx, captured } = fabricate({
    activeContext: {
      tenantId: OTHER_SUPPLIER,
      membershipId: MEMBERSHIP,
      tenantRole: "supplier_admin",
    },
    params: { orderId: ORDER_ID },
  });
  await getSupplierOrderHandler(stub)(ctx as never);
  assertEquals(captured.status, 404);
});

class StubFulfillmentService extends SupplierOrderFulfillmentService {
  lastActor: SupplierActor | null = null;

  constructor() {
    super({} as any, {} as any, {} as any, {} as any);
  }

  override async acknowledgeOrder(actor: SupplierActor, orderId: string) {
    this.lastActor = actor;
    if (actor.supplierTenantId !== SUPPLIER_TENANT) {
      throw PrescriptionServiceError.notFound(
        "supplier_order_not_found",
        "Supplier order does not exist.",
      );
    }
    return { ...detail, supplierOrderId: orderId, status: "acknowledged" as const };
  }

  override async shipOrder(actor: SupplierActor, orderId: string) {
    this.lastActor = actor;
    return { ...detail, supplierOrderId: orderId, status: "shipped" as const };
  }
}

Deno.test("supplier_admin can acknowledge order", testOpts, async () => {
  const stub = new StubFulfillmentService();
  const { ctx, captured } = fabricate({ params: { orderId: ORDER_ID } });
  await acknowledgeSupplierOrderHandler(stub)(ctx as never);
  assertEquals(captured.status, 200);
  assertNoForbiddenKeys(captured.body);
  assertEquals(stub.lastActor?.supplierTenantId, SUPPLIER_TENANT);
});

Deno.test("pharmacist cannot acknowledge supplier order", testOpts, async () => {
  const stub = new StubFulfillmentService();
  const { ctx, captured } = fabricate({
    user: { id: "user-1", role: "pharmacist" },
    activeContext: {
      tenantId: SUPPLIER_TENANT,
      membershipId: MEMBERSHIP,
      tenantRole: "pharmacist",
    },
    params: { orderId: ORDER_ID },
  });
  await acknowledgeSupplierOrderHandler(stub)(ctx as never);
  assertEquals(captured.status, 403);
  assertEquals(stub.lastActor, null);
});

Deno.test("patient cannot ship supplier order", testOpts, async () => {
  const stub = new StubFulfillmentService();
  const { ctx, captured } = fabricate({
    user: { id: "user-1", role: "patient" },
    activeContext: {
      tenantId: SUPPLIER_TENANT,
      membershipId: MEMBERSHIP,
      tenantRole: "patient",
    },
    params: { orderId: ORDER_ID },
  });
  await shipSupplierOrderHandler(stub)(ctx as never);
  assertEquals(captured.status, 403);
});

Deno.test("sanitized detail has no PHI fields", testOpts, async () => {
  const stub = new StubViewService();
  const { ctx, captured } = fabricate({ params: { orderId: ORDER_ID } });
  await getSupplierOrderHandler(stub)(ctx as never);
  const json = JSON.stringify(captured.body);
  assertEquals(json.includes("patient"), false);
  assertEquals(json.includes("prescription"), false);
  assertEquals(json.includes("diagnosis"), false);
  assertEquals(json.includes("adherence"), false);
  assertEquals(json.includes("notes"), false);
});
