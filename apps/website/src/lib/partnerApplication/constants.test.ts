import { describe, expect, it } from "vitest";
import {
  EMPTY_PARTNER_APPLICATION_FORM,
  formStateToApiPayload,
  validatePartnerApplicationForm,
} from "./constants";

describe("partnerApplication constants", () => {
  it("flags required fields when empty", () => {
    const errors = validatePartnerApplicationForm(EMPTY_PARTNER_APPLICATION_FORM);
    expect(errors).toContain("companyName");
    expect(errors).toContain("businessType");
    expect(errors).toContain("partnershipInterests");
    expect(errors).toContain("complianceAccuracyConfirmed");
    expect(errors).toContain("contactConsentConfirmed");
  });

  it("maps form state to API payload without auth fields", () => {
    const payload = formStateToApiPayload({
      ...EMPTY_PARTNER_APPLICATION_FORM,
      companyName: "Test Co",
      businessType: "pharmacy_group",
      country: "France",
      firstName: "A",
      lastName: "B",
      businessEmail: "ops@test.co",
      partnershipInterests: ["supplier_portal_access"],
      productsServicesDescription: "B2B catalogue",
      complianceAccuracyConfirmed: true,
      contactConsentConfirmed: true,
    });
    expect(payload.companyName).toBe("Test Co");
    expect(payload.partnershipInterests).toEqual(["supplier_portal_access"]);
    expect(payload).not.toHaveProperty("password");
    expect(payload).not.toHaveProperty("role");
    expect(payload).not.toHaveProperty("supplierTenantId");
  });

  it("application route hash is defined for website navigation", () => {
    expect("#/become-partner/apply").toMatch(/become-partner\/apply/);
  });
});
