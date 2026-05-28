/**
 * Inventory PR C — handler-level tests for supplier reorder routes.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  approveReorderProposalHandler,
  createSupplierOrderHandler,
  listReorderProposalsHandler,
  listSupplierOrdersHandler,
  rejectReorderProposalHandler,
} from "../../../backend/modules/prescriptions/routes/pharmacySupplier.ts";
import {
  PharmacySupplierService,
} from "../../../backend/modules/prescriptions/services/pharmacySupplierService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type {
  ApproveReorderProposalBody,
  CreateSupplierOrderBody,
  ReorderProposalListItem,
  SupplierOrderDetail,
} from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

interface CapturedResponse {
  status: number;
  body: unknown;
  type?: string;
}

interface CtxOpts {
  user?: { id: string; role: string } | null;
  activeContext?:
    | { tenantId: string; membershipId: string }
    | null;
  queryString?: string;
  params?: Record<string, string>;
  jsonBody?: unknown;
}

function fabricate(opts: CtxOpts = {}) {
  const captured: CapturedResponse = { status: 0, body: null };
  const path = opts.params?.proposalId
    ? `/api/pharmacy/reorder-proposals/${opts.params.proposalId}/approve`
    : opts.params?.orderId
    ? `/api/pharmacy/supplier-orders/${opts.params.orderId}`
    : "/api/pharmacy/reorder-proposals";

  const url = new URL(
    `http://test.local${path}${
      opts.queryString ? "?" + opts.queryString : ""
    }`,
  );

  const bodyFn = ({ type }: { type: string }) => {
    if (type !== "json") throw new Error("only json supported");
    return { value: Promise.resolve(opts.jsonBody ?? {}) };
  };

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        role: "pharmacist",
      },
      activeContext: opts.activeContext === null
        ? undefined
        : opts.activeContext ?? {
          tenantId: "66666666-6666-4666-8666-666666666666",
          membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        },
    },
    params: opts.params ?? {},
    request: {
      url,
      headers: new Headers({
        "content-type": "application/json",
        "content-length": "2",
      }),
      body: bodyFn,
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
      set type(v: string | undefined) {
        captured.type = v;
      },
    },
  };
  return { ctx, captured };
}

function fakeProposal(
  overrides: Partial<ReorderProposalListItem> = {},
): ReorderProposalListItem {
  return {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    pharmacyTenantId: "66666666-6666-4666-8666-666666666666",
    stockItemId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    suggestedQuantity: 20,
    reason: "below reorder threshold",
    status: "pending",
    approvedByUserId: null,
    approvedAt: null,
    rejectedAt: null,
    rejectionReason: null,
    resultingSupplierOrderId: null,
    b2bSupplierProductId: null,
    createdAt: "2026-05-10T12:00:00.000Z",
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP13",
    medicationName: "Paracetamol 500mg",
    linkedCatalogProduct: null,
    ...overrides,
  };
}

class StubSupplierService extends PharmacySupplierService {
  listCalls = 0;
  approveCalls = 0;
  rejectCalls = 0;
  createOrderCalls = 0;

  constructor(
    private readonly mode: "ok" | "forbidden_approve" | "forbidden_create",
  ) {
    super();
  }

  override async listProposals(
    _actor: PrescriptionActor,
  ): Promise<{ items: ReorderProposalListItem[] }> {
    this.listCalls++;
    return { items: [fakeProposal()] };
  }

  override async approveProposal(
    actor: PrescriptionActor,
    proposalId: string,
    _body: ApproveReorderProposalBody = {},
  ): Promise<{
    proposal: ReorderProposalListItem;
    supplierOrder: SupplierOrderDetail;
  }> {
    this.approveCalls++;
    if (this.mode === "forbidden_approve") {
      throw PrescriptionServiceError.forbidden(
        "missing_pharmacy_capability",
        "This action requires the 'pharmacy.reorder_proposal.approve' capability.",
      );
    }
    return {
      proposal: fakeProposal({ id: proposalId, status: "ordered" }),
      supplierOrder: {
        order: {
          id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
          pharmacyTenantId: actor.tenantId,
          supplierId: null,
          status: "draft" as const,
          expectedDeliveryDate: null,
          createdByUserId: actor.userId,
          notes: null,
          createdAt: "2026-05-10T12:00:00.000Z",
          updatedAt: "2026-05-10T12:00:00.000Z",
          submittedAt: null,
          acknowledgedAt: null,
          shippedAt: null,
          shipmentCarrier: null,
          shipmentTrackingNumber: null,
          receivedAt: null,
          deliveredAt: null,
          cancelledAt: null,
        },
        items: [],
        actors: {
          createdByUserId: "00000000-0000-4000-8000-000000000001",
          submittedByUserId: null,
          receivedByUserId: null,
        },
        stockReceipts: [],
      },
    };
  }

  override async rejectProposal(
    actor: PrescriptionActor,
    proposalId: string,
    body: { rejectionReason: string },
  ) {
    this.rejectCalls++;
    if (this.mode === "forbidden_approve") {
      throw PrescriptionServiceError.forbidden(
        "missing_pharmacy_capability",
        "This action requires the 'pharmacy.reorder_proposal.approve' capability.",
      );
    }
    return {
      proposal: fakeProposal({
        id: proposalId,
        status: "rejected",
        rejectionReason: body.rejectionReason,
      }),
    };
  }

  override async listSupplierOrders() {
    return {
      items: [{
        id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        pharmacyTenantId: "66666666-6666-4666-8666-666666666666",
        supplierId: null,
        status: "draft" as const,
        expectedDeliveryDate: null,
        createdByUserId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        notes: null,
        createdAt: "2026-05-10T12:00:00.000Z",
        updatedAt: "2026-05-10T12:00:00.000Z",
        lineCount: 1,
      }],
    };
  }

  override async createSupplierOrder(
    _actor: PrescriptionActor,
    _body: CreateSupplierOrderBody,
  ): Promise<SupplierOrderDetail> {
    this.createOrderCalls++;
    if (this.mode === "forbidden_create") {
      throw PrescriptionServiceError.forbidden(
        "missing_pharmacy_capability",
        "This action requires the 'pharmacy.supplier_order.create' capability.",
      );
    }
    return {
      order: {
        id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        pharmacyTenantId: "66666666-6666-4666-8666-666666666666",
        supplierId: null,
        status: "draft" as const,
        expectedDeliveryDate: null,
        createdByUserId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        notes: null,
        createdAt: "2026-05-10T12:00:00.000Z",
        updatedAt: "2026-05-10T12:00:00.000Z",
        submittedAt: null,
        acknowledgedAt: null,
        shippedAt: null,
        shipmentCarrier: null,
        shipmentTrackingNumber: null,
        receivedAt: null,
        deliveredAt: null,
        cancelledAt: null,
      },
      items: [],
      actors: {
        createdByUserId: "00000000-0000-4000-8000-000000000001",
        submittedByUserId: null,
        receivedByUserId: null,
      },
      stockReceipts: [],
    };
  }
}

Deno.test("pharmacist can list reorder proposals", testOpts, async () => {
  const stub = new StubSupplierService("ok");
  const { ctx, captured } = fabricate();
  await listReorderProposalsHandler(stub)(ctx as never);
  assertEquals(captured.status, 200);
  assertEquals(stub.listCalls, 1);
  const body = captured.body as { items: unknown[] };
  assertEquals(body.items.length, 1);
});

Deno.test("pharmacist cannot approve reorder proposal", testOpts, async () => {
  const stub = new StubSupplierService("forbidden_approve");
  const { ctx, captured } = fabricate({
    params: { proposalId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" },
    jsonBody: {},
  });
  await approveReorderProposalHandler(stub)(ctx as never);
  assertEquals(captured.status, 403);
  const body = captured.body as { code: string };
  assertEquals(body.code, "missing_pharmacy_capability");
});

Deno.test("pharmacy owner can approve reorder proposal", testOpts, async () => {
  const stub = new StubSupplierService("ok");
  const { ctx, captured } = fabricate({
    user: {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      role: "pharmacy_owner",
    },
    params: { proposalId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" },
    jsonBody: {},
  });
  await approveReorderProposalHandler(stub)(ctx as never);
  assertEquals(captured.status, 200);
  assertEquals(stub.approveCalls, 1);
});

Deno.test("pharmacist cannot create supplier order", testOpts, async () => {
  const stub = new StubSupplierService("forbidden_create");
  const { ctx, captured } = fabricate({
    jsonBody: {
      items: [{
        medicationCode: "3400930000000",
        medicationCodeSystem: "CIP13",
        medicationName: "Test",
        quantityOrdered: 5,
      }],
    },
  });
  await createSupplierOrderHandler(stub)(ctx as never);
  assertEquals(captured.status, 403);
});

Deno.test("pharmacy owner can create supplier order", testOpts, async () => {
  const stub = new StubSupplierService("ok");
  const { ctx, captured } = fabricate({
    user: {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      role: "pharmacy_owner",
    },
    jsonBody: {
      items: [{
        medicationCode: "3400930000000",
        medicationCodeSystem: "CIP13",
        medicationName: "Test",
        quantityOrdered: 5,
      }],
    },
  });
  await createSupplierOrderHandler(stub)(ctx as never);
  assertEquals(captured.status, 201);
  assertEquals(stub.createOrderCalls, 1);
});

Deno.test("pharmacist can list supplier orders", testOpts, async () => {
  const stub = new StubSupplierService("ok");
  const { ctx, captured } = fabricate({
    queryString: "",
  });
  // fabricate defaults to reorder-proposals path; use custom ctx for supplier orders
  const url = new URL("http://test.local/api/pharmacy/supplier-orders");
  (ctx.request as { url: URL }).url = url;
  await listSupplierOrdersHandler(stub)(ctx as never);
  assertEquals(captured.status, 200);
});

Deno.test("reject requires rejection reason via service", testOpts, async () => {
  const stub = new StubSupplierService("ok");
  const { ctx, captured } = fabricate({
    user: {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      role: "pharmacy_owner",
    },
    params: { proposalId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" },
    jsonBody: { rejectionReason: "already on order" },
  });
  await rejectReorderProposalHandler(stub)(ctx as never);
  assertEquals(captured.status, 200);
  assertEquals(stub.rejectCalls, 1);
});
