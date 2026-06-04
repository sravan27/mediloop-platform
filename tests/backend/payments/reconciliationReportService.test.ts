import {
  assert,
  assertEquals,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { computeDifferenceCodes } from "../../../backend/modules/payments/repositories/reconciliationReportRowMapper.ts";
import { ReconciliationReportService } from "../../../backend/modules/payments/services/reconciliationReportService.ts";
import type { ReconciliationReportRow } from "../../../backend/modules/payments/types/reconciliationReport.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const ORDER_ID = "11111111-1111-4111-8111-111111111111";
const TENANT_ID = "44444444-4444-4444-8444-444444444444";

function sampleRow(
  overrides: Partial<ReconciliationReportRow> = {},
): ReconciliationReportRow {
  return {
    orderId: ORDER_ID,
    prescriptionId: "22222222-2222-4222-8222-222222222222",
    pharmacyTenantId: TENANT_ID,
    patientId: "33333333-3333-4333-8333-333333333333",
    totalAmount: 100,
    stripePatientAmount: 25,
    cnsClaimedAmount: 75,
    coveredAmount: 75,
    patientDueAmount: 25,
    ledgerStatus: "payment_paid",
    paymentProviderStatus: "succeeded",
    stripeCheckoutSessionId: "cs_test",
    stripePaymentIntentId: "pi_test",
    claimReference: "CLAIM-1",
    refundedAmount: null,
    refundedAt: null,
    paymentProvider: "stripe",
    providerRecordId: "cs_test",
    orderStatus: "paid",
    ledgerCreatedAt: "2026-06-01T00:00:00.000Z",
    ledgerUpdatedAt: "2026-06-01T01:00:00.000Z",
    paymentSucceededAt: "2026-06-01T01:00:00.000Z",
    paymentUpdatedAt: "2026-06-01T01:00:00.000Z",
    isUnresolved: false,
    differenceCodes: [],
    chargebackOpen: false,
    refundStatus: null,
    ...overrides,
  };
}

function makeService(rows: ReconciliationReportRow[]) {
  const repo = {
    listReportRows: async (
      filters: { manualReviewOnly?: boolean; unresolvedOnly?: boolean },
      forcedTenantId?: string | null,
    ) => {
      let filtered = [...rows];
      if (forcedTenantId) {
        filtered = filtered.filter((r) => r.pharmacyTenantId === forcedTenantId);
      }
      if (filters.manualReviewOnly) {
        filtered = filtered.filter((r) =>
          r.ledgerStatus === "manual_review_required"
        );
      }
      if (filters.unresolvedOnly) {
        filtered = filtered.filter((r) => r.isUnresolved);
      }
      return { rows: filtered, count: filtered.length };
    },
    aggregateSummary: async (
      _filters: unknown,
      forcedTenantId?: string | null,
    ) => {
      let filtered = [...rows];
      if (forcedTenantId) {
        filtered = filtered.filter((r) => r.pharmacyTenantId === forcedTenantId);
      }
      return {
        totalStripePatientAmount: filtered.reduce(
          (s, r) => s + r.stripePatientAmount,
          0,
        ),
        totalCnsClaimedAmount: filtered.reduce(
          (s, r) => s + r.cnsClaimedAmount,
          0,
        ),
        totalOrderAmount: filtered.reduce((s, r) => s + r.totalAmount, 0),
        unresolvedCount: filtered.filter((r) => r.isUnresolved).length,
        manualReviewCount: filtered.filter((r) =>
          r.ledgerStatus === "manual_review_required"
        ).length,
      };
    },
    upsertDailySnapshot: async () => ({
      snapshotDate: "2026-06-01",
      totalRows: rows.length,
      unresolvedRows: rows.filter((r) => r.isUnresolved).length,
      manualReviewRows: rows.filter((r) =>
        r.ledgerStatus === "manual_review_required"
      ).length,
      totals: {},
      createdAt: new Date().toISOString(),
    }),
    listSnapshots: async () => [],
  };

  return new ReconciliationReportService(repo as never);
}

Deno.test({
  ...testOpts,
  name: "getReport aggregates Stripe + ledger values correctly",
  async fn() {
    const service = makeService([
      sampleRow(),
      sampleRow({
        orderId: "22222222-2222-4222-8222-222222222222",
        stripePatientAmount: 50,
        cnsClaimedAmount: 50,
        totalAmount: 100,
      }),
    ]);

    const result = await service.getReport({});
    assertStrictEquals(result.count, 2);
    assertEquals(result.summary.totalStripePatientAmount, 75);
    assertEquals(result.summary.totalCnsClaimedAmount, 125);
    assertEquals(result.summary.totalOrderAmount, 200);
  },
});

Deno.test({
  ...testOpts,
  name: "getManualReviewQueue returns only manual-review rows",
  async fn() {
    const service = makeService([
      sampleRow(),
      sampleRow({
        orderId: "22222222-2222-4222-8222-222222222222",
        ledgerStatus: "manual_review_required",
        isUnresolved: true,
        differenceCodes: ["manual_review_required"],
      }),
      sampleRow({
        orderId: "33333333-3333-4333-8333-333333333333",
        ledgerStatus: "chargeback_open",
        isUnresolved: true,
      }),
    ]);

    const result = await service.getManualReviewQueue({});
    assertStrictEquals(result.rows.length, 1);
    assertEquals(result.rows[0].ledgerStatus, "manual_review_required");
  },
});

Deno.test({
  ...testOpts,
  name: "getUnresolvedDifferences filter catches mismatched payment/ledger states",
  async fn() {
    const mismatch = sampleRow({
      ledgerStatus: "checkout_pending",
      paymentProviderStatus: "succeeded",
      isUnresolved: true,
      differenceCodes: computeDifferenceCodes({
        orderId: ORDER_ID,
        prescriptionId: "22222222-2222-4222-8222-222222222222",
        pharmacyTenantId: TENANT_ID,
        patientId: "33333333-3333-4333-8333-333333333333",
        totalAmount: 100,
        stripePatientAmount: 25,
        cnsClaimedAmount: 75,
        coveredAmount: 75,
        patientDueAmount: 25,
        ledgerStatus: "checkout_pending",
        paymentProviderStatus: "succeeded",
        stripeCheckoutSessionId: "cs_test",
        stripePaymentIntentId: "pi_test",
        claimReference: "CLAIM-1",
        refundedAmount: null,
        refundedAt: null,
        paymentProvider: "stripe",
        providerRecordId: "cs_test",
        orderStatus: "paid",
        ledgerCreatedAt: "2026-06-01T00:00:00.000Z",
        ledgerUpdatedAt: "2026-06-01T01:00:00.000Z",
        paymentSucceededAt: "2026-06-01T01:00:00.000Z",
        paymentUpdatedAt: "2026-06-01T01:00:00.000Z",
        chargebackOpen: false,
        refundStatus: null,
      }),
    });

    const service = makeService([
      sampleRow(),
      mismatch,
    ]);

    const result = await service.getUnresolvedDifferences({});
    assertStrictEquals(result.rows.length, 1);
    assert(
      result.rows[0].differenceCodes.includes("payment_succeeded_ledger_not_paid"),
    );
  },
});

Deno.test({
  ...testOpts,
  name: "computeDifferenceCodes flags split mismatch on settlement-complete status",
  fn() {
    const codes = computeDifferenceCodes({
      orderId: ORDER_ID,
      prescriptionId: "22222222-2222-4222-8222-222222222222",
      pharmacyTenantId: TENANT_ID,
      patientId: "33333333-3333-4333-8333-333333333333",
      totalAmount: 100,
      stripePatientAmount: 60,
      cnsClaimedAmount: 50,
      coveredAmount: 75,
      patientDueAmount: 25,
      ledgerStatus: "payment_paid",
      paymentProviderStatus: "succeeded",
      stripeCheckoutSessionId: "cs_test",
      stripePaymentIntentId: "pi_test",
      claimReference: "CLAIM-1",
      refundedAmount: null,
      refundedAt: null,
      paymentProvider: "stripe",
      providerRecordId: "cs_test",
      orderStatus: "paid",
      ledgerCreatedAt: "2026-06-01T00:00:00.000Z",
      ledgerUpdatedAt: "2026-06-01T01:00:00.000Z",
      paymentSucceededAt: "2026-06-01T01:00:00.000Z",
      paymentUpdatedAt: "2026-06-01T01:00:00.000Z",
      chargebackOpen: false,
      refundStatus: null,
    });
    assert(codes.includes("double_billing_split_mismatch"));
  },
});

Deno.test({
  ...testOpts,
  name: "persistDailySnapshot does not call fetch (no external APIs)",
  async fn() {
    const globalFetch = globalThis.fetch;
    let fetchCalled = false;
    globalThis.fetch = (...args: Parameters<typeof fetch>) => {
      fetchCalled = true;
      return globalFetch(...args);
    };

    try {
      const service = makeService([sampleRow()]);
      await service.persistDailySnapshot("2026-06-01");
      assertStrictEquals(fetchCalled, false);
    } finally {
      globalThis.fetch = globalFetch;
    }
  },
});
