/**
 * Handler-level tests for reconciliation report routes (read-only).
 */

import { assertEquals, assertStrictEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { Context } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  manualReviewQueueHandler,
  reconciliationReportHandler,
  resolveReconciliationAccess,
  unresolvedDifferencesHandler,
} from "../../../backend/modules/payments/routes/reconciliationReports.ts";
import type { ReconciliationReportResult } from "../../../backend/modules/payments/types/reconciliationReport.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const TENANT_A = "44444444-4444-4444-8444-444444444444";
const TENANT_B = "55555555-5555-4555-8555-555555555555";

interface CapturedResponse {
  status: number;
  body: unknown;
}

function fabricate(opts: {
  user?: { id: string; role: string } | null;
  activeContext?: { tenantId: string } | null;
  search?: string;
  method?: string;
} = {}) {
  const captured: CapturedResponse = { status: 0, body: null };
  const url = new URL(
    `http://test.local/api/admin/reconciliation/report${opts.search ?? ""}`,
  );

  const state: Record<string, unknown> = {};
  if (opts.user !== null) {
    state.user = opts.user ?? { id: "admin-1", role: "superadmin" };
  }
  if (opts.activeContext) {
    state.activeContext = opts.activeContext;
  }

  const ctx = {
    state,
    request: {
      url: url.toString(),
      method: opts.method ?? "GET",
      headers: new Headers(),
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

const fakeResult: ReconciliationReportResult = {
  rows: [{
    orderId: "11111111-1111-4111-8111-111111111111",
    prescriptionId: "22222222-2222-4222-8222-222222222222",
    pharmacyTenantId: TENANT_A,
    patientId: "33333333-3333-4333-8333-333333333333",
    totalAmount: 100,
    stripePatientAmount: 25,
    cnsClaimedAmount: 75,
    coveredAmount: 75,
    patientDueAmount: 25,
    ledgerStatus: "manual_review_required",
    paymentProviderStatus: "succeeded",
    stripeCheckoutSessionId: "cs_test",
    stripePaymentIntentId: "pi_test",
    claimReference: null,
    refundedAmount: null,
    refundedAt: null,
    paymentProvider: "stripe",
    providerRecordId: "cs_test",
    orderStatus: "preparing",
    ledgerCreatedAt: "2026-06-01T00:00:00.000Z",
    ledgerUpdatedAt: "2026-06-01T01:00:00.000Z",
    paymentSucceededAt: "2026-06-01T01:00:00.000Z",
    paymentUpdatedAt: "2026-06-01T01:00:00.000Z",
    isUnresolved: true,
    differenceCodes: ["manual_review_required"],
    chargebackOpen: false,
    refundStatus: null,
  }],
  count: 1,
  limit: 100,
  offset: 0,
  filters: {},
  summary: {
    totalStripePatientAmount: 25,
    totalCnsClaimedAmount: 75,
    totalOrderAmount: 100,
    unresolvedCount: 1,
    manualReviewCount: 1,
  },
};

const readOnlyService = {
  getReport: async () => fakeResult,
  getManualReviewQueue: async () => fakeResult,
  getUnresolvedDifferences: async () => fakeResult,
  persistDailySnapshot: async () => {
    throw new Error("mutations not allowed");
  },
  listDailySnapshots: async () => [],
};

Deno.test({
  ...testOpts,
  name: "resolveReconciliationAccess — patient denied",
  fn() {
    const { ctx } = fabricate({ user: { id: "p1", role: "patient" } });
    assertEquals(resolveReconciliationAccess(ctx), null);
  },
});

Deno.test({
  ...testOpts,
  name: "resolveReconciliationAccess — pharmacist requires active tenant",
  fn() {
    const { ctx: noTenant } = fabricate({
      user: { id: "ph1", role: "pharmacist" },
    });
    assertEquals(resolveReconciliationAccess(noTenant), null);

    const { ctx: withTenant } = fabricate({
      user: { id: "ph1", role: "pharmacist" },
      activeContext: { tenantId: TENANT_A },
    });
    assertEquals(resolveReconciliationAccess(withTenant)?.scope, "tenant");
  },
});

Deno.test({
  ...testOpts,
  name: "reconciliation report — superadmin 200 read-only",
  async fn() {
    const { ctx, captured } = fabricate();
    await reconciliationReportHandler(readOnlyService as never)(ctx);
    assertStrictEquals(captured.status, 200);
    assertEquals((captured.body as ReconciliationReportResult).count, 1);
  },
});

Deno.test({
  ...testOpts,
  name: "reconciliation report — patient 403",
  async fn() {
    const { ctx, captured } = fabricate({
      user: { id: "p1", role: "patient" },
    });
    await reconciliationReportHandler(readOnlyService as never)(ctx);
    assertStrictEquals(captured.status, 403);
  },
});

Deno.test({
  ...testOpts,
  name: "reconciliation report — pharmacist cross-tenant query 403",
  async fn() {
    const { ctx, captured } = fabricate({
      user: { id: "ph1", role: "pharmacist" },
      activeContext: { tenantId: TENANT_A },
      search: `?pharmacyTenantId=${TENANT_B}`,
    });
    await reconciliationReportHandler(readOnlyService as never)(ctx);
    assertStrictEquals(captured.status, 403);
  },
});

Deno.test({
  ...testOpts,
  name: "manual review queue — returns manual-review rows only via service",
  async fn() {
    let manualReviewFlag = false;
    const service = {
      ...readOnlyService,
      getManualReviewQueue: async () => {
        manualReviewFlag = true;
        return fakeResult;
      },
    };
    const { ctx, captured } = fabricate({
      search: "/manual-review-queue",
    });
    await manualReviewQueueHandler(service as never)(ctx);
    assertStrictEquals(captured.status, 200);
    assertStrictEquals(manualReviewFlag, true);
  },
});

Deno.test({
  ...testOpts,
  name: "unresolved differences — pharmacist allowed for own tenant",
  async fn() {
    let forcedTenant: string | null | undefined;
    const service = {
      ...readOnlyService,
      getUnresolvedDifferences: async (
        _filters: unknown,
        options: { forcedTenantId?: string | null },
      ) => {
        forcedTenant = options.forcedTenantId;
        return fakeResult;
      },
    };
    const { ctx, captured } = fabricate({
      user: { id: "ph1", role: "pharmacy_owner" },
      activeContext: { tenantId: TENANT_A },
    });
    await unresolvedDifferencesHandler(service as never)(ctx);
    assertStrictEquals(captured.status, 200);
    assertEquals(forcedTenant, TENANT_A);
  },
});

Deno.test({
  ...testOpts,
  name: "endpoints are GET read-only — service has no mutation methods invoked",
  async fn() {
    let reportCalls = 0;
    const service = {
      getReport: async () => {
        reportCalls++;
        return fakeResult;
      },
      getManualReviewQueue: async () => fakeResult,
      getUnresolvedDifferences: async () => fakeResult,
      persistDailySnapshot: async () => {
        throw new Error("should not mutate");
      },
      listDailySnapshots: async () => [],
    };

    const { ctx } = fabricate({ method: "GET" });
    await reconciliationReportHandler(service as never)(ctx);
    assertStrictEquals(reportCalls, 1);
  },
});
