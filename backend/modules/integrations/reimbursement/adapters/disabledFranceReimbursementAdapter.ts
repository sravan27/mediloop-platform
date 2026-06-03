import type { ReimbursementEligibilityAdapter } from "./reimbursementEligibilityAdapter.ts";
import type {
  ReimbursementEligibilityInput,
  ReimbursementEligibilityResult,
} from "../types/reimbursementEligibility.ts";
import { sumOrderLineTotal } from "../utils/reimbursementAmounts.ts";

/** FR stub — same as LU disabled until CPAM adapter exists. */
export class DisabledFranceReimbursementAdapter
  implements ReimbursementEligibilityAdapter {
  readonly jurisdiction = "FR" as const;

  async evaluate(
    input: ReimbursementEligibilityInput,
  ): Promise<ReimbursementEligibilityResult> {
    const totalAmount = sumOrderLineTotal(input.lines);
    return {
      status: "not_configured",
      totalAmount,
      coveredAmount: 0,
      patientDueAmount: totalAmount,
      errors: [
        {
          code: "reimbursement_not_configured",
          message:
            "France national reimbursement adapter is not configured.",
        },
      ],
    };
  }
}
