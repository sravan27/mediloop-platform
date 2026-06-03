import type {
  ReimbursementEligibilityInput,
  ReimbursementEligibilityResult,
} from "../types/reimbursementEligibility.ts";

/** Port for national reimbursement eligibility (Rail B). */
export interface ReimbursementEligibilityAdapter {
  readonly jurisdiction: "LU" | "FR";
  evaluate(input: ReimbursementEligibilityInput): Promise<ReimbursementEligibilityResult>;
}
