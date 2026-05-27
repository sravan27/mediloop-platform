/**
 * GET /api/prescriptions/orders — patient order list (SELECT-only).
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { listPatientOrdersHandler } from "../../../backend/modules/prescriptions/routes/patientPharmacyOrders.ts";
import { pharmacyOrderRepository } from "../../../backend/modules/prescriptions/repositories/pharmacyOrderRepository.ts";
import type { PatientOrderListItem } from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PATIENT_ID = "22222222-2222-4222-8222-222222222222";

interface CapturedResponse {
  status: number;
  body: unknown;
  type?: string;
}
function fabricate(opts: {
  user?: { id: string; role: string } | null;
  limit?: string;
} = {}) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };
  const url = new URL(
    `http://test.local/api/prescriptions/orders${
      opts.limit != null ? `?limit=${opts.limit}` : ""
    }`,
  );

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: PATIENT_ID,
        role: "patient",
      },
    },
    params: {},
    request: {
      ip: "127.0.0.1",
      headers: new Headers(),
      url,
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

const SAMPLE: PatientOrderListItem[] = [{
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  prescriptionId: "11111111-1111-4111-8111-111111111111",
  pharmacyTenantId: "66666666-6666-4666-8666-666666666666",
  pharmacyDisplayName: "City Pharmacy",
  status: "awaiting_payment",
  patientDueAmount: 12.5,
  currencyCode: "EUR",
  refillRequestId: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  lockedForPaymentAt: "2026-01-02T00:00:00.000Z",
  paidAt: null,
}];

Deno.test("GET /api/prescriptions/orders — 200 for patient", testOpts, async () => {
  const original = pharmacyOrderRepository.listByPatient;
  pharmacyOrderRepository.listByPatient = async (patientId, opts) => {
    assertEquals(patientId, PATIENT_ID);
    assertEquals(opts?.limit, 50);
    return SAMPLE;
  };

  try {
    const { ctx, captured } = fabricate();
    await listPatientOrdersHandler()(ctx as never);
    assertEquals(captured.status, 200);
    assertEquals(
      (captured.body as { orders: PatientOrderListItem[] }).orders,
      SAMPLE,
    );
  } finally {
    pharmacyOrderRepository.listByPatient = original;
  }
});

Deno.test("GET /api/prescriptions/orders — 401 without user", testOpts, async () => {
  const { ctx, captured } = fabricate({ user: null });
  await listPatientOrdersHandler()(ctx as never);
  assertEquals(captured.status, 401);
});

Deno.test("GET /api/prescriptions/orders — respects limit cap", testOpts, async () => {
  const original = pharmacyOrderRepository.listByPatient;
  pharmacyOrderRepository.listByPatient = async (_patientId, opts) => {
    assertEquals(opts?.limit, 100);
    return [];
  };

  try {
    const { ctx, captured } = fabricate({ limit: "500" });
    await listPatientOrdersHandler()(ctx as never);
    assertEquals(captured.status, 200);
    assertEquals((captured.body as { orders: unknown[] }).orders, []);
  } finally {
    pharmacyOrderRepository.listByPatient = original;
  }
});
