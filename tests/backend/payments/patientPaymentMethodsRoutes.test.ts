/**
 * PR 1 — patient payment method routes: auth + payment data boundary on responses.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  listPaymentMethodsHandler,
} from "../../../backend/modules/payments/routes/patientPaymentMethods.ts";
import {
  PatientPaymentMethodService,
} from "../../../backend/modules/payments/services/patientPaymentMethodService.ts";
import { assertNoSensitivePaymentFields } from "../../../backend/modules/payments/services/paymentDataBoundary.ts";
import type { PatientPaymentMethodDto } from "../../../backend/modules/payments/types/patientPaymentMethod.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PATIENT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function fabricateCtx(user?: { id: string; role: string } | null) {
  const captured: { status: number; body: unknown; type?: string } = {
    status: 0,
    body: null,
  };
  const ctx = {
    state: {
      user: user === null ? undefined : user ?? { id: PATIENT_ID, role: "patient" },
    },
    params: {} as Record<string, string>,
    request: {
      ip: "127.0.0.1",
      headers: { get: () => null },
      body: () => ({ value: Promise.resolve({}) }),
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

class StubPaymentMethodService extends PatientPaymentMethodService {
  constructor(private readonly methods: PatientPaymentMethodDto[]) {
    super({} as never);
  }

  override list(_userId: string): Promise<PatientPaymentMethodDto[]> {
    return Promise.resolve(this.methods);
  }
}

Deno.test(
  "GET list returns 401 without user",
  testOpts,
  async () => {
    const { ctx, captured } = fabricateCtx(null);
    await listPaymentMethodsHandler()(ctx as never);
    assertEquals(captured.status, 401);
  },
);

Deno.test(
  "GET list response passes payment data boundary",
  testOpts,
  async () => {
    const stub = new StubPaymentMethodService([
      {
        id: "11111111-1111-4111-8111-111111111111",
        stripePaymentMethodId: "pm_abc",
        brand: "visa",
        last4: "4242",
        expMonth: 4,
        expYear: 2028,
        billingName: "Test",
        isDefault: true,
        createdAt: "2026-01-01T00:00:00Z",
      },
    ]);
    const { ctx, captured } = fabricateCtx();
    await listPaymentMethodsHandler(stub)(ctx as never);
    assertEquals(captured.status, 200);
    assertNoSensitivePaymentFields(captured.body);
    const body = captured.body as { paymentMethods: PatientPaymentMethodDto[] };
    assertEquals(body.paymentMethods[0].last4, "4242");
    assertEquals(
      Object.prototype.hasOwnProperty.call(body.paymentMethods[0], "pan"),
      false,
    );
  },
);
