/**
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PharmacyMedicationCatalogPage from "./PharmacyMedicationCatalogPage";

vi.mock("@/hooks/auth/useWorkspaceContext", () => ({
  usePharmacyOperationalApi: () => ({
    enabled: true,
    bootstrapping: false,
    needsPharmacyWorkspace: false,
  }),
}));

vi.mock("@/hooks/auth/useAutoPharmacyOperationalWorkspace", () => ({
  useAutoPharmacyOperationalWorkspace: () => {},
  usePharmacyWorkspaceQueryScope: () => ({
    membershipId: "ph-membership",
    tenantId: "pharmacy-tenant",
  }),
}));

vi.mock("@/components/routing/ProtectedRoute", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/layout/PharmacistLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/services/pharmacyMedicationCatalogApi", () => ({
  searchPharmacyMedicationCatalog: vi.fn(),
}));

vi.mock("@/services/pharmacyInventoryApi", () => ({
  createPharmacyStockFromMedicationCatalog: vi.fn(),
}));

import { searchPharmacyMedicationCatalog } from "@/services/pharmacyMedicationCatalogApi";

const catalogRow = {
  medicationCatalogId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  code: "3400930000000",
  codeSystem: "CIP13",
  sourceSystem: "BDPM",
  normalizedDisplayName: "Doliprane 500 mg",
  brandName: "Doliprane",
  genericName: null,
  activeSubstance: "PARACETAMOL",
  strength: "500 mg",
  dosageForm: "comprimé",
  routeOfAdministration: null,
  packageUnitCount: null,
  packageUnitType: null,
  atcCode: "N02BE01",
  prescriptionRequired: true,
  securedPrescriptionRequired: false,
  controlledSubstanceFlag: false,
  marketingAuthorizationStatus: "authorized",
  country: "FR",
  language: "fr",
};

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <PharmacyMedicationCatalogPage />
    </QueryClientProvider>,
  );
}

describe("PharmacyMedicationCatalogPage", () => {
  beforeEach(() => {
    vi.mocked(searchPharmacyMedicationCatalog).mockResolvedValue({
      items: [catalogRow],
      total: 1,
    });
  });

  it("shows Add to pharmacy stock action after search", async () => {
    renderPage();
    fireEvent.change(screen.getByLabelText(/search/i), {
      target: { value: "doli" },
    });
    expect(
      await screen.findByRole("button", { name: /add to pharmacy stock/i }),
    ).toBeTruthy();
  });

  it("opens modal with private stock confirmation copy", async () => {
    renderPage();
    fireEvent.change(screen.getByLabelText(/search/i), {
      target: { value: "doli" },
    });
    const btn = await screen.findByRole("button", {
      name: /add to pharmacy stock/i,
    });
    fireEvent.click(btn);
    expect(
      await screen.findByText(
        /private pharmacy stock.*will not appear in the public marketplace/i,
      ),
    ).toBeTruthy();
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toMatch(/prescription required/i);
  });
});
