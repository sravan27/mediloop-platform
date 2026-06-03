import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  evaluateReimbursementEligibility,
  resolveCheckoutPatientDueAmount,
} from "../../../../backend/modules/integrations/reimbursement/reimbursementEligibilityService.ts";
import {
  canApplyLuxembourgReimbursementCheckout,
  isLuxembourgReimbursementFeatureFlagSet,
  resolveReimbursementEligibilityAdapter,
} from "../../../../backend/modules/integrations/reimbursement/reimbursementEligibilityResolver.ts";
import {
  assertReimbursementComplianceGate,
  isLuxembourgReimbursementEnabled,
  ReimbursementComplianceGateError,
} from "../../../../backend/modules/payments/services/reimbursementComplianceGate.ts";
import {
  getForbiddenNationalBillingPhrases,
  getReimbursementAvailabilityLabel,
} from "../../../../apps/dashboard/src/lib/nationalBillingCopy.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function withEnv(
  vars: Record<string, string | undefined>,
  fn: () => void | Promise<void>,
): void | Promise<void> {
  const prev: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) {
    prev[key] = Deno.env.get(key);
    const v = vars[key];
    if (v === undefined) Deno.env.delete(key);
    else Deno.env.set(key, v);
  }
  try {
    return fn();
  } finally {
    for (const [key, v] of Object.entries(prev)) {
      if (v === undefined) Deno.env.delete(key);
      else Deno.env.set(key, v);
    }
  }
}

const sampleInput = {
  jurisdiction: "LU" as const,
  patientId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  pharmacyTenantId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  orderId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  lines: [
    {
      medicationId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      quantity: 1,
      unitPrice: 100,
      reimbursementRate: 80,
    },
  ],
};

Deno.test(
  "resolveReimbursementEligibilityAdapter returns disabled LU adapter",
  testOpts,
  () => {
    const adapter = resolveReimbursementEligibilityAdapter("LU");
    assertEquals(adapter.jurisdiction, "LU");
  },
);

Deno.test(
  "LU disabled adapter returns not_configured and full patient due",
  testOpts,
  async () => {
    withEnv({ LUXEMBOURG_REIMBURSEMENT_ENABLED: undefined }, async () => {
      assertEquals(isLuxembourgReimbursementFeatureFlagSet(), false);
      const result = await evaluateReimbursementEligibility(sampleInput);
      assertEquals(result.status, "not_configured");
      assertEquals(result.coveredAmount, 0);
      assertEquals(result.patientDueAmount, 100);

      const checkout = resolveCheckoutPatientDueAmount(result, {
        jurisdiction: "LU",
      });
      assertEquals(checkout.patientDueAmount, 100);
      assertEquals(checkout.reimbursedAmount, 0);
    });
  },
);

Deno.test(
  "production gate blocks enabled reimbursement without compliance reviewed",
  testOpts,
  () => {
    withEnv({
      LUXEMBOURG_REIMBURSEMENT_ENABLED: "true",
      NODE_ENV: "production",
      PAYMENT_HEALTH_COMPLIANCE_REVIEWED: undefined,
    }, () => {
      assertThrows(
        () => assertReimbursementComplianceGate(),
        ReimbursementComplianceGateError,
      );
      assertThrows(
        () => isLuxembourgReimbursementEnabled(),
        ReimbursementComplianceGateError,
      );
      assertEquals(canApplyLuxembourgReimbursementCheckout(), false);
    });
  },
);

Deno.test(
  "reimbursement copy avoids forbidden CNS marketing phrases",
  testOpts,
  () => {
    const forbidden = getForbiddenNationalBillingPhrases();
    const samples = [
      getReimbursementAvailabilityLabel({
        reimbursementEnabled: false,
        nationalLinkStatus: "not_linked",
        hasClaimReference: false,
      }),
      getReimbursementAvailabilityLabel({
        reimbursementEnabled: true,
        nationalLinkStatus: "linked",
        hasClaimReference: true,
      }),
    ];
    for (const text of samples) {
      for (const phrase of forbidden) {
        assertEquals(text.includes(phrase), false);
      }
    }
  },
);
