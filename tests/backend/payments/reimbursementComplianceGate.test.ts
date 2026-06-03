import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  assertReimbursementComplianceGate,
  isLuxembourgReimbursementEnabled,
  ReimbursementComplianceGateError,
} from "../../../backend/modules/payments/services/reimbursementComplianceGate.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function withEnv(
  vars: Record<string, string | undefined>,
  fn: () => void,
): void {
  const prev: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) {
    prev[key] = Deno.env.get(key);
    const v = vars[key];
    if (v === undefined) Deno.env.delete(key);
    else Deno.env.set(key, v);
  }
  try {
    fn();
  } finally {
    for (const [key, v] of Object.entries(prev)) {
      if (v === undefined) Deno.env.delete(key);
      else Deno.env.set(key, v);
    }
  }
}

Deno.test(
  "isLuxembourgReimbursementEnabled is false when flag unset",
  testOpts,
  () => {
    withEnv({
      LUXEMBOURG_REIMBURSEMENT_ENABLED: undefined,
      NODE_ENV: "development",
    }, () => {
      assertEquals(isLuxembourgReimbursementEnabled(), false);
    });
  },
);

Deno.test(
  "production blocks reimbursement without compliance reviewed",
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
    });
  },
);

Deno.test(
  "production allows reimbursement when compliance reviewed",
  testOpts,
  () => {
    withEnv({
      LUXEMBOURG_REIMBURSEMENT_ENABLED: "true",
      NODE_ENV: "production",
      PAYMENT_HEALTH_COMPLIANCE_REVIEWED: "1",
    }, () => {
      assertEquals(isLuxembourgReimbursementEnabled(), true);
    });
  },
);
