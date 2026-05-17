/**
 * Inventory PR A — handler-level tests for GET /api/pharmacy/stock.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { listStockHandler } from "../../../backend/modules/prescriptions/routes/pharmacyStock.ts";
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
}

function fabricate(opts: CtxOpts = {}) {
  const captured: CapturedResponse = { status: 0, body: null };
  const url = new URL(
    `http://test.local/api/pharmacy/stock${
      opts.queryString ? "?" + opts.queryString : ""
    }`,
  );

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
    request: {
      url,
      headers: new Headers(),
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
    batchNumber: "LOT-1",
    quantityAvailable: 4,
    quantityReserved: 1,
    reorderThreshold: 10,
    availabilityStatus: "low_stock",
    isLowStock: true,
    hasPendingSupplierOrder: false,
    expectedRestockDate: null,
    lastMovementAt: "2026-05-10T12:00:00.000Z",
    ...overrides,
  };
}

Deno.test("listStock: pharmacist with active context returns items", testOpts, async () => {
  let capturedActor: PrescriptionActor | undefined;
  let capturedQuery: ListPharmacyStockQuery | undefined;

  const service = {
    list(actor: PrescriptionActor, query: ListPharmacyStockQuery) {
      capturedActor = actor;
      capturedQuery = query;
      return Promise.resolve({ items: [fakeStockRow()] });
    },
  } as unknown as PharmacyStockService;

  const { ctx, captured } = fabricate({
    queryString: "search=para&lowStock=true&limit=50",
  });
  await listStockHandler(service)(ctx as never);

  assertEquals(captured.status, 200);
  const body = captured.body as { items: PharmacyStockListItem[] };
  assertEquals(body.items.length, 1);
  assertEquals(body.items[0].medicationName, "Paracetamol 500mg");
  assertEquals(capturedActor?.tenantId, "66666666-6666-4666-8666-666666666666");
  assertEquals(capturedQuery?.search, "para");
  assertEquals(capturedQuery?.lowStock, "true");
  assertEquals(capturedQuery?.limit, "50");
});

Deno.test("listStock: 401 without user or active context", testOpts, async () => {
  const service = { list: () => Promise.resolve({ items: [] }) } as unknown as PharmacyStockService;
  const { ctx, captured } = fabricate({ user: null });
  await listStockHandler(service)(ctx as never);
  assertEquals(captured.status, 401);
});

Deno.test("listStock: doctor role surfaces 403 from service", testOpts, async () => {
  const service = {
    list() {
      return Promise.reject(
        PrescriptionServiceError.forbidden(
          "role_cannot_access_pharmacy_stock",
          "Only pharmacy staff can view inventory.",
        ),
      );
    },
  } as unknown as PharmacyStockService;

  const { ctx, captured } = fabricate({
    user: { id: "doc-1", role: "doctor" },
  });
  await listStockHandler(service)(ctx as never);
  assertEquals(captured.status, 403);
  const body = captured.body as { code: string };
  assertEquals(body.code, "role_cannot_access_pharmacy_stock");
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
