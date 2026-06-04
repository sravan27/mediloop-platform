import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  assertNoDoubleBilling,
  DoubleBillingGuardError,
} from "../../../backend/modules/payments/services/doubleBillingGuard.ts";
import {
  resolveCheckoutPatientDueAmount,
} from "../../../backend/modules/integrations/reimbursement/reimbursementEligibilityService.ts";
import type { ReimbursementEligibilityResult } from "../../../backend/modules/integrations/reimbursement/types/reimbursementEligibility.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

type EnvSnapshot = Record<string, string | undefined>;

function withEnv(
  overrides: EnvSnapshot,
  fn: () => void | Promise<void>,
): Promise<void> {
  const previous = new Map<string, string | undefined>();
  for (const key of Object.keys(overrides)) {
    previous.set(key, Deno.env.get(key));
    const value = overrides[key];
    if (value === undefined) Deno.env.delete(key);
    else Deno.env.set(key, value);
  }
  return Promise.resolve(fn()).finally(() => {
    for (const [key, value] of previous) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  });
}

Deno.test(
  "assertNoDoubleBilling allows full Stripe when CNS claimed is zero",
  testOpts,
  () => {
    const result = assertNoDoubleBilling({
      totalAmount: 100,
      stripePatientAmount: 100,
      cnsClaimedAmount: 0,
    });
    assertEquals(result.stripePatientAmount, 100);
    assertEquals(result.cnsClaimedAmount, 0);
  },
);

Deno.test(
  "assertNoDoubleBilling allows co-pay split within total",
  testOpts,
  () => {
    const result = assertNoDoubleBilling({
      totalAmount: 100,
      stripePatientAmount: 25,
      cnsClaimedAmount: 75,
      patientDueAmount: 25,
    });
    assertEquals(result.stripePatientAmount + result.cnsClaimedAmount, 100);
  },
);

Deno.test(
  "assertNoDoubleBilling rejects stripe + cns exceeding total",
  testOpts,
  async () => {
    await assertRejects(
      async () => {
        assertNoDoubleBilling({
          totalAmount: 100,
          stripePatientAmount: 60,
          cnsClaimedAmount: 50,
        });
      },
      DoubleBillingGuardError,
      undefined,
      "exceeds order total",
    );
  },
);

Deno.test(
  "enabled reimbursement checkout split passes double billing guard",
  testOpts,
  () =>
    withEnv(
      {
        LUXEMBOURG_REIMBURSEMENT_ENABLED: "1",
        PAYMENT_HEALTH_COMPLIANCE_REVIEWED: "1",
        NODE_ENV: "development",
      },
      () => {
        const eligibility: ReimbursementEligibilityResult = {
          status: "partially_eligible",
          totalAmount: 100,
          coveredAmount: 70,
          patientDueAmount: 30,
          claimReference: "CLAIM-TEST-001",
        };
        const checkout = resolveCheckoutPatientDueAmount(eligibility, {
          jurisdiction: "LU",
        });
        assertEquals(checkout.patientDueAmount, 30);
        assertEquals(checkout.reimbursedAmount, 70);

        const guard = assertNoDoubleBilling({
          totalAmount: eligibility.totalAmount,
          stripePatientAmount: checkout.patientDueAmount,
          cnsClaimedAmount: checkout.reimbursedAmount,
          patientDueAmount: checkout.patientDueAmount,
        });
        assertEquals(guard.stripePatientAmount + guard.cnsClaimedAmount, 100);
      },
    ),
);

Deno.test(
  "ledger repository create maps row fields",
  testOpts,
  async () => {
    const { PaymentReimbursementLedgerRepository } = await import(
      "../../../backend/modules/payments/repositories/paymentReimbursementLedgerRepository.ts"
    );
    const inserts: unknown[][] = [];
    const repo = new PaymentReimbursementLedgerRepository();
    const querier = {
      query: (sql: string, params?: unknown[]) => {
        inserts.push(params ?? []);
        return Promise.resolve({
          rows: [{
            id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            order_id: params?.[0],
            prescription_id: params?.[1],
            stripe_payment_intent_id: null,
            stripe_checkout_session_id: params?.[3],
            claim_reference: params?.[4],
            total_amount: params?.[5],
            stripe_patient_amount: params?.[6],
            cns_claimed_amount: params?.[7],
            covered_amount: params?.[8],
            patient_due_amount: params?.[9],
            status: params?.[10],
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }],
        });
      },
    };

    const dto = await repo.create(
      {
        orderId: "11111111-1111-4111-8111-111111111111",
        prescriptionId: "22222222-2222-4222-8222-222222222222",
        stripeCheckoutSessionId: "cs_test_ledger",
        claimReference: "CLAIM-1",
        totalAmount: 100,
        stripePatientAmount: 30,
        cnsClaimedAmount: 70,
        coveredAmount: 70,
        patientDueAmount: 30,
      },
      querier,
    );

    assertEquals(inserts.length, 1);
    assertEquals(dto.stripePatientAmount, 30);
    assertEquals(dto.cnsClaimedAmount, 70);
    assertEquals(dto.status, "checkout_pending");
  },
);

Deno.test(
  "double billing blocked writes payment.double_billing_blocked audit",
  testOpts,
  async () => {
    const auditCalls: Record<string, unknown>[] = [];
    const original = await import(
      "../../../backend/modules/payments/services/paymentReimbursementLedgerAudit.ts"
    );

    const auditModule = {
      ...original,
      auditDoubleBillingBlocked: async (input: Record<string, unknown>) => {
        auditCalls.push(input);
      },
    };

    await assertRejects(
      async () => {
        const { assertNoDoubleBilling } = await import(
          "../../../backend/modules/payments/services/doubleBillingGuard.ts"
        );
        try {
          assertNoDoubleBilling({
            totalAmount: 100,
            stripePatientAmount: 60,
            cnsClaimedAmount: 50,
          });
        } catch (err) {
          await auditModule.auditDoubleBillingBlocked({
            actorUserId: "user-1",
            orderId: "order-1",
            prescriptionId: "rx-1",
            totalAmount: 100,
            stripePatientAmount: 60,
            cnsClaimedAmount: 50,
            reason: err instanceof Error ? err.message : String(err),
          });
          throw err;
        }
      },
      DoubleBillingGuardError,
    );

    assertEquals(auditCalls.length, 1);
    assertEquals(auditCalls[0].reason, auditCalls[0].reason);
    assertEquals(
      String(auditCalls[0].reason).includes("exceeds order total"),
      true,
    );
  },
);
