/**
 * Inventory PR A — handler-level tests for GET /api/pharmacy/stock.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  adjustStockHandler,
  listStockHandler,
  listStockMovementsHandler,
} from "../../../backend/modules/prescriptions/routes/pharmacyStock.ts";
import { PharmacyStockRepository } from "../../../backend/modules/prescriptions/repositories/pharmacyStockRepository.ts";
import {
  PharmacyStockService,
  type ListPharmacyStockQuery,
} from "../../../backend/modules/prescriptions/services/pharmacyStockService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type { PharmacyStockListItem } from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

interface CapturedResponse {
  status: number;
  body: unknown;
  type?: string;
}

interface CtxOpts {
  user?: { id: string; role: string } | null;
  activeContext?:
    | { tenantId: string; membershipId: string; tenantRole?: string }
    | null;
  queryString?: string;
  params?: Record<string, string>;
  jsonBody?: unknown;
}
function fabricate(opts: CtxOpts = {}) {
  const captured: CapturedResponse = { status: 0, body: null };
  const path = opts.params?.stockItemId
    ? `/api/pharmacy/stock/${opts.params.stockItemId}/movements`
    : "/api/pharmacy/stock";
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

function fakeStockRow(
  overrides: Partial<PharmacyStockListItem> = {},
): PharmacyStockListItem {
  return {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP13",
    medicationName: "Paracetamol 500mg",
    medicationCatalogId: null,
    catalogDisplayName: null,
    batchNumber: "LOT-1",
    quantityAvailable: 4,
    quantityReserved: 1,
    reorderThreshold: 10,
    availabilityStatus: "low_stock",
    isLowStock: true,
    hasPendingSupplierOrder: false,
    expectedRestockDate: null,
    lastMovementAt: "2026-05-10T12:00:00.000Z",
    expiryDate: null,
    prescriptionRequired: false,
    securedPrescriptionRequired: false,
    controlledSubstanceFlag: false,
    isMarketplaceEligible: false,
    hasMarketplaceListing: false,
    isParapharmacy: false,
    ...overrides,
  } as PharmacyStockListItem;
}

Deno.test("listStock: pharmacist with active context returns items", testOpts, async () => {
  let capturedActor: PrescriptionActor | undefined;
  let capturedQuery: ListPharmacyStockQuery | undefined;

  const service = {
    list(actor: PrescriptionActor, query: ListPharmacyStockQuery) {
      capturedActor = actor;
      capturedQuery = query;
      return Promise.resolve({ items: [fakeStockRow()], total: 1 });
    },
  } as unknown as PharmacyStockService;

  const { ctx, captured } = fabricate({
    queryString: "search=para&lowStock=true&limit=50",
  });
  await listStockHandler(service)(ctx as never);

  assertEquals(captured.status, 200);
  const body = captured.body as { items: PharmacyStockListItem[]; total: number };
  assertEquals(body.items.length, 1);
  assertEquals(body.total, 1);
  assertEquals(body.items[0].medicationName, "Paracetamol 500mg");
  assertEquals(capturedActor?.tenantId, "66666666-6666-4666-8666-666666666666");
  assertEquals(capturedQuery?.search, "para");
  assertEquals(capturedQuery?.lowStock, "true");
  assertEquals(capturedQuery?.limit, "50");
});

Deno.test("listStock: 401 without user or active context", testOpts, async () => {
  const service = { list: () => Promise.resolve({ items: [], total: 0 }) } as unknown as PharmacyStockService;
  const { ctx, captured } = fabricate({ user: null });
  await listStockHandler(service)(ctx as never);
  assertEquals(captured.status, 401);
});

Deno.test("listStock: doctor role surfaces 403 from service", testOpts, async () => {
  const repo = {
    listInventoryForPharmacy: () => Promise.resolve([]),
  } as unknown as PharmacyStockRepository;
  const service = new PharmacyStockService(repo);

  const { ctx, captured } = fabricate({
    user: { id: "doc-1", role: "doctor" },
  });
  await listStockHandler(service)(ctx as never);
  assertEquals(captured.status, 403);
  const body = captured.body as { code: string };
  assertEquals(body.code, "role_cannot_access_pharmacy");
});

Deno.test("adjustStock: doctor role surfaces 403 from capability guard", testOpts, async () => {
  const service = new PharmacyStockService({} as never, {} as never);
  const { ctx, captured } = fabricate({
    user: { id: "doc-1", role: "doctor" },
    params: { stockItemId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
    jsonBody: { kind: "received", quantity: 1, note: "test adjust" },
  });
  await adjustStockHandler(service)(ctx as never);
  assertEquals(captured.status, 403);
  const body = captured.body as { code: string };
  assertEquals(body.code, "role_cannot_access_pharmacy");
});

Deno.test("listStock: forwards underOrder and discontinued filters", testOpts, async () => {
  let capturedQuery: ListPharmacyStockQuery | undefined;
  const service = {
    list(_actor: PrescriptionActor, query: Record<string, unknown>) {
      capturedQuery = query;
      return Promise.resolve({ items: [] });
    },
  } as unknown as PharmacyStockService;

  const { ctx, captured } = fabricate({
    queryString: "underOrder=true&discontinued=true&status=under_order",
  });
  await listStockHandler(service)(ctx as never);
  assertEquals(captured.status, 200);
  assertEquals(capturedQuery?.underOrder, "true");
  assertEquals(capturedQuery?.discontinued, "true");
  assertEquals(capturedQuery?.status, "under_order");
});

Deno.test("listStockMovements: returns movements envelope", testOpts, async () => {
  const service = {
    listMovements: () =>
      Promise.resolve({
        stockItem: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
        movements: [{ id: "m1" }],
      }),
  } as unknown as PharmacyStockService;

  const { ctx, captured } = fabricate({
    params: { stockItemId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
  });
  await listStockMovementsHandler(service)(ctx as never);
  assertEquals(captured.status, 200);
  const body = captured.body as { movements: unknown[] };
  assertEquals(body.movements.length, 1);
});

Deno.test("adjustStock: forwards body to service", testOpts, async () => {
  let capturedBody: unknown = null;
  const service = {
    adjust(_actor: PrescriptionActor, _id: string, body: unknown) {
      capturedBody = body;
      return Promise.resolve({
        stockItem: {},
        movement: {},
        quantitiesBefore: { quantityAvailable: 10, quantityReserved: 0 },
        quantitiesAfter: { quantityAvailable: 15, quantityReserved: 0 },
      });
    },
  } as unknown as PharmacyStockService;

  const { ctx, captured } = fabricate({
    params: { stockItemId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
    jsonBody: {
      kind: "received",
      quantity: 5,
      note: "Inbound delivery",
    },
  });
  await adjustStockHandler(service)(ctx as never);
  assertEquals(captured.status, 200);
  assertEquals(
    (capturedBody as { kind: string }).kind,
    "received",
  );
});
