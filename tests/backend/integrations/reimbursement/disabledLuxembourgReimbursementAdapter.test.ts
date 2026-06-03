import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { DisabledLuxembourgReimbursementAdapter } from "../../../../backend/modules/integrations/reimbursement/adapters/disabledLuxembourgReimbursementAdapter.ts";
import type { ReimbursementEligibilityInput } from "../../../../backend/modules/integrations/reimbursement/types/reimbursementEligibility.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const sampleInput: ReimbursementEligibilityInput = {
  jurisdiction: "LU",
  patientId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  pharmacyTenantId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  orderId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  lines: [
    {
      medicationId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      quantity: 2,
      unitPrice: 10.5,
      reimbursementRate: 65,
    },
  ],
};

Deno.test(
  "DisabledLuxembourgReimbursementAdapter returns not_configured",
  testOpts,
  async () => {
    const adapter = new DisabledLuxembourgReimbursementAdapter();
    const result = await adapter.evaluate(sampleInput);
    assertEquals(result.status, "not_configured");
    assertEquals(result.totalAmount, 21);
    assertEquals(result.coveredAmount, 0);
    assertEquals(result.patientDueAmount, 21);
  },
);
