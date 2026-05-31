import { describe, expect, it, vi, beforeEach } from "vitest";
import { fetchPatientDefaultPharmacyDisplay } from "./patientDefaultPharmacy";

vi.mock("@/lib/activeContext", () => ({
  getAccessToken: vi.fn(),
}));

vi.mock("@/services/prescriptionsApi", () => ({
  getMyPreferredPharmacy: vi.fn(),
}));

vi.mock("@/services/clinicalApi", () => ({
  fetchPatientDefaultPharmacyApi: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: vi.fn(),
  },
}));

import { getAccessToken } from "@/lib/activeContext";
import { getMyPreferredPharmacy } from "@/services/prescriptionsApi";
import { fetchPatientDefaultPharmacyApi } from "@/services/clinicalApi";

describe("fetchPatientDefaultPharmacyDisplay", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("prefers preferred pharmacy tenant over legacy user_pharmacies row", async () => {
    vi.mocked(getAccessToken).mockReturnValue("token");
    vi.mocked(getMyPreferredPharmacy).mockResolvedValue({
      tenantId: "tenant-1",
      displayName: "City Pharmacy",
    });
    vi.mocked(fetchPatientDefaultPharmacyApi).mockResolvedValue({
      id: "legacy-1",
      name: "Legacy Pharmacy",
      address: "1 Main St",
      city: "Lux",
      postal_code: "1234",
      phone: null,
      hours: null,
      email: null,
      endorsed: true,
      created_at: null,
    });

    const result = await fetchPatientDefaultPharmacyDisplay("user-1");
    expect(result?.id).toBe("tenant-1");
    expect(result?.name).toBe("City Pharmacy");
    expect(fetchPatientDefaultPharmacyApi).not.toHaveBeenCalled();
  });

  it("falls back to legacy default pharmacy when preferred is unset", async () => {
    vi.mocked(getAccessToken).mockReturnValue("token");
    vi.mocked(getMyPreferredPharmacy).mockResolvedValue(null);
    vi.mocked(fetchPatientDefaultPharmacyApi).mockResolvedValue({
      id: "legacy-1",
      name: "Legacy Pharmacy",
      address: "1 Main St",
      city: "Lux",
      postal_code: "1234",
      phone: "123",
      hours: "9-5",
      email: null,
      endorsed: true,
      created_at: null,
    });

    const result = await fetchPatientDefaultPharmacyDisplay("user-1");
    expect(result?.id).toBe("legacy-1");
    expect(result?.name).toBe("Legacy Pharmacy");
  });
});
