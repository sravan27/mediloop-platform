/**
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { PharmacyMedicationCatalogBrowsePage } from "./PharmacyMedicationCatalogPage";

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

vi.mock("@/services/pharmacyMedicationCatalogApi", () => ({
  searchPharmacyMedicationCatalog: vi.fn(),
}));

vi.mock("@/services/pharmacyInventoryApi", () => ({
  createPharmacyStockFromMedicationCatalog: vi.fn(),
}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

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
      <MemoryRouter>
        <PharmacyMedicationCatalogBrowsePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function getAddToStockActionButton() {
  const buttons = screen.getAllByRole("button", { name: /add to stock/i });
  const actionButton = buttons.find((element) => element.tagName === "BUTTON");
  if (!actionButton) {
    throw new Error("Expected an Add to stock action button");
  }
  return actionButton;
}

describe("PharmacyMedicationCatalogBrowsePage", () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    vi.mocked(searchPharmacyMedicationCatalog).mockResolvedValue({
      items: [catalogRow],
      total: 1,
    });
  });

  it("renders shared catalog shell controls", () => {
    renderPage();
    expect(screen.getByPlaceholderText(/search name, code, active substance/i)).toBeTruthy();
    expect(screen.getByLabelText("Grid view")).toBeTruthy();
    expect(screen.getByLabelText("List view")).toBeTruthy();
    expect(screen.getByLabelText("Sort by")).toBeTruthy();
  });

  it("loads and renders the first page without a search term", async () => {
    renderPage();
    await waitFor(() => {
      expect(searchPharmacyMedicationCatalog).toHaveBeenCalledWith(
        expect.objectContaining({
          sortBy: "name",
          sortDir: "asc",
          limit: 20,
          offset: 0,
        }),
      );
    });
    expect(searchPharmacyMedicationCatalog).toHaveBeenCalledWith(
      expect.not.objectContaining({ search: expect.any(String) }),
    );
    expect(await screen.findByText("Doliprane 500 mg")).toBeTruthy();
    expect(screen.queryByText(/enter at least 2 characters/i)).toBeNull();
  });

  it("shows Add to Stock and no marketplace cart action on initial load", async () => {
    renderPage();
    await waitFor(() => {
      expect(getAddToStockActionButton()).toBeTruthy();
    });
    expect(screen.queryByRole("button", { name: /add to cart/i })).toBeNull();
  });

  it("filters results when search input changes", async () => {
    renderPage();
    await waitFor(() => expect(searchPharmacyMedicationCatalog).toHaveBeenCalled());
    vi.mocked(searchPharmacyMedicationCatalog).mockClear();
    fireEvent.change(screen.getByPlaceholderText(/search name, code, active substance/i), {
      target: { value: "morphine" },
    });
    await waitFor(() => {
      expect(searchPharmacyMedicationCatalog).toHaveBeenCalledWith(
        expect.objectContaining({ search: "morphine" }),
      );
    });
  });

  it("renders regulated badges on medication cards", async () => {
    renderPage();
    expect(await screen.findByText("Prescription required")).toBeTruthy();
    expect(await screen.findByText("BDPM")).toBeTruthy();
  });

  it("shows empty state only when the catalog returns no rows", async () => {
    vi.mocked(searchPharmacyMedicationCatalog).mockResolvedValue({
      items: [],
      total: 0,
    });
    renderPage();
    expect(await screen.findByText("No matches")).toBeTruthy();
    expect(screen.queryByText("Doliprane 500 mg")).toBeNull();
  });

  it("paginates without a search term", async () => {
    vi.mocked(searchPharmacyMedicationCatalog).mockResolvedValue({
      items: [catalogRow],
      total: 25,
    });
    renderPage();
    await waitFor(() => expect(searchPharmacyMedicationCatalog).toHaveBeenCalled());
    fireEvent.click(await screen.findByRole("button", { name: "2" }));
    await waitFor(() => {
      expect(searchPharmacyMedicationCatalog).toHaveBeenCalledWith(
        expect.objectContaining({ offset: 20, limit: 20 }),
      );
    });
  });

  it("opens add-to-stock modal from card action", async () => {
    renderPage();
    await waitFor(() => expect(getAddToStockActionButton()).toBeTruthy());
    fireEvent.click(getAddToStockActionButton());
    expect(
      await screen.findByText(
        /private pharmacy stock.*will not appear in the public marketplace/i,
      ),
    ).toBeTruthy();
  });

  it("navigates to detail route when a card is clicked", async () => {
    renderPage();
    fireEvent.click(await screen.findByText("Doliprane 500 mg"));
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(
        `/pharmacy/medication-catalog/${catalogRow.medicationCatalogId}`,
        expect.objectContaining({ state: expect.any(Object) }),
      );
    });
  });
});
