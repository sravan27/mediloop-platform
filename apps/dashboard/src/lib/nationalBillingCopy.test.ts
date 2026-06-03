import { describe, expect, it } from "vitest";
import {
  getForbiddenNationalBillingPhrases,
  getNationalBillingLabel,
  getOfficialPrescriptionLabel,
  getReimbursementAvailabilityLabel,
} from "./nationalBillingCopy";

describe("nationalBillingCopy", () => {
  it("uses safe CNS linked wording", () => {
    expect(getNationalBillingLabel("linked")).toBe("CNS profile linked");
    expect(getNationalBillingLabel("linked")).not.toContain("Connected to CNS");
  });

  it("does not expose forbidden phrases in default labels", () => {
    const forbidden = getForbiddenNationalBillingPhrases();
    const samples = [
      getNationalBillingLabel("pending_verification"),
      getReimbursementAvailabilityLabel({
        reimbursementEnabled: false,
        nationalLinkStatus: "not_linked",
        hasClaimReference: false,
      }),
      getOfficialPrescriptionLabel("not_applicable"),
    ];
    for (const text of samples) {
      for (const phrase of forbidden) {
        expect(text).not.toContain(phrase);
      }
    }
  });

  it("states full patient pay when reimbursement disabled", () => {
    expect(
      getReimbursementAvailabilityLabel({
        reimbursementEnabled: false,
        nationalLinkStatus: "linked",
        hasClaimReference: false,
      }),
    ).toContain("patient pays full amount");
  });
});
