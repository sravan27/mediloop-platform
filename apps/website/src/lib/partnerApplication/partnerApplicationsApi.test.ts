import { afterEach, describe, expect, it, vi } from "vitest";
import { submitPartnerApplication } from "./partnerApplicationsApi";
import { EMPTY_PARTNER_APPLICATION_FORM } from "./constants";

describe("submitPartnerApplication", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("POSTs to partner-applications without creating accounts", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: "uuid-1",
        status: "pending",
        createdAt: "2026-05-16T00:00:00Z",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const form = {
      ...EMPTY_PARTNER_APPLICATION_FORM,
      companyName: "Co",
      businessType: "other",
      country: "LU",
      firstName: "A",
      lastName: "B",
      businessEmail: "a@co.lu",
      partnershipInterests: ["other"],
      productsServicesDescription: "Services",
      complianceAccuracyConfirmed: true,
      contactConsentConfirmed: true,
    };

    const result = await submitPartnerApplication(form);
    expect(result.status).toBe("pending");
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/partner-applications");
    expect(init.method).toBe("POST");
    const body = JSON.parse(String(init.body));
    expect(body).not.toHaveProperty("password");
    expect(body).not.toHaveProperty("supplierTenantId");
  });
});
