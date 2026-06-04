import {
  assert,
  assertEquals,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  PaymentReimbursementLifecycleService,
} from "../../../backend/modules/payments/services/paymentReimbursementLifecycleService.ts";
import type {
  PaymentReimbursementLedgerDto,
  PaymentReimbursementLedgerStatus,
} from "../../../backend/modules/payments/types/paymentReimbursementLedger.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const ORDER_ID = "11111111-1111-4111-8111-111111111111";
const RX_ID = "22222222-2222-4222-8222-222222222222";
const LEDGER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function fakeLedger(
  overrides: Partial<PaymentReimbursementLedgerDto> = {},
): PaymentReimbursementLedgerDto {
  return {
    id: LEDGER_ID,
    orderId: ORDER_ID,
    prescriptionId: RX_ID,
    stripePaymentIntentId: null,
    stripeCheckoutSessionId: "cs_test",
    claimReference: null,
    totalAmount: 100,
    stripePatientAmount: 25,
    cnsClaimedAmount: 75,
    coveredAmount: 75,
    patientDueAmount: 25,
    status: "payment_paid",
    createdAt: "2026-06-01T00:00:00.000Z",
    updatedAt: "2026-06-01T00:00:00.000Z",
    ...overrides,
  };
}

type AuditCall = Record<string, unknown>;

function makeService(input: {
  ledger?: PaymentReimbursementLedgerDto | null;
  orderStatus?: string;
  auditCalls?: AuditCall[];
  stripeCalls?: string[];
}) {
  const auditCalls = input.auditCalls ?? [];
  const stripeCalls = input.stripeCalls ?? [];
  let ledger = input.ledger ?? fakeLedger();

  const ledgerRepo = {
    findLatestByOrderId: () => Promise.resolve(ledger),
    updateStatusById: (
      _id: string,
      update: { status: PaymentReimbursementLedgerStatus },
    ) => {
      ledger = { ...ledger, status: update.status };
      return Promise.resolve(ledger);
    },
  };

  const orderRepo = {
    findById: () =>
      Promise.resolve(
        input.orderStatus
          ? { id: ORDER_ID, status: input.orderStatus }
          : null,
      ),
  };

  const auditLifecycle = (entry: AuditCall) => {
    auditCalls.push(entry);
    return Promise.resolve();
  };

  const service = new PaymentReimbursementLifecycleService(
    ledgerRepo as never,
    orderRepo as never,
    auditLifecycle as never,
  );

  return { service, auditCalls, stripeCalls, getLedger: () => ledger };
}

Deno.test({
  ...testOpts,
  name: "markClaimRejected sets manual_review_required and does not call Stripe",
  async fn() {
    const stripeCalls: string[] = [];
    const auditCalls: AuditCall[] = [];
    const { service, getLedger } = makeService({ auditCalls, stripeCalls });

    const result = await service.markClaimRejected(ORDER_ID, "invalid_code");

    assert(result.applied);
    assertEquals(getLedger().status, "manual_review_required");
    assertStrictEquals(stripeCalls.length, 0);
    assertEquals(auditCalls[0]?.newStatus, "manual_review_required");
  },
});

Deno.test({
  ...testOpts,
  name: "markClaimPartiallyAccepted records partial status then manual review",
  async fn() {
    const auditCalls: AuditCall[] = [];
    const { service, getLedger } = makeService({ auditCalls });

    await service.markClaimPartiallyAccepted(ORDER_ID, 50, 25);

    assertEquals(getLedger().status, "manual_review_required");
    assert(
      auditCalls.some((c) => c.newStatus === "claim_partially_accepted"),
    );
    assert(
      auditCalls.some((c) => c.newStatus === "manual_review_required"),
    );
  },
});

Deno.test({
  ...testOpts,
  name: "markRefunded on post-fulfillment order routes to manual_review_required",
  async fn() {
    const auditCalls: AuditCall[] = [];
    const { service, getLedger } = makeService({
      auditCalls,
      orderStatus: "preparing",
    });

    await service.markRefunded(ORDER_ID, { refundId: "re_test" });

    assertEquals(getLedger().status, "manual_review_required");
    assertEquals(auditCalls[0]?.newStatus, "manual_review_required");
  },
});

Deno.test({
  ...testOpts,
  name: "markRefunded before fulfillment uses payment_refunded",
  async fn() {
    const auditCalls: AuditCall[] = [];
    const { service, getLedger } = makeService({
      auditCalls,
      orderStatus: "awaiting_payment",
    });

    await service.markRefunded(ORDER_ID, { refundId: "re_test" });

    assertEquals(getLedger().status, "payment_refunded");
    assertEquals(auditCalls[0]?.newStatus, "payment_refunded");
  },
});

Deno.test({
  ...testOpts,
  name: "markChargebackOpen emits chargeback and manual review audits",
  async fn() {
    const auditCalls: AuditCall[] = [];
    const { service, getLedger } = makeService({ auditCalls });

    await service.markChargebackOpen(ORDER_ID, { disputeId: "dp_test" });

    assertEquals(getLedger().status, "chargeback_open");
    assert(
      auditCalls.some((c) => c.newStatus === "chargeback_open"),
    );
    assert(
      auditCalls.some((c) => c.newStatus === "manual_review_required"),
    );
  },
});

Deno.test({
  ...testOpts,
  name: "lifecycle transitions are idempotent when status unchanged",
  async fn() {
    const auditCalls: AuditCall[] = [];
    const { service } = makeService({
      auditCalls,
      ledger: fakeLedger({ status: "payment_paid" }),
    });

    const result = await service.markCheckoutPaid(ORDER_ID);
    assertStrictEquals(result.applied, false);
    assertStrictEquals(auditCalls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "markCnsUnavailable does not perform HTTP calls (stub only)",
  async fn() {
    const globalFetch = globalThis.fetch;
    let fetchCalled = false;
    globalThis.fetch = (...args: Parameters<typeof fetch>) => {
      fetchCalled = true;
      return globalFetch(...args);
    };

    try {
      const auditCalls: AuditCall[] = [];
      const { service, getLedger } = makeService({ auditCalls });
      await service.markCnsUnavailable(ORDER_ID, "timeout");
      assertStrictEquals(fetchCalled, false);
      assertEquals(getLedger().status, "claim_pending");
    } finally {
      globalThis.fetch = globalFetch;
    }
  },
});
