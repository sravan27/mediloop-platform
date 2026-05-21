/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { PharmacyMedicationCatalogBrowsePage } from "@/pages/pharmacy/PharmacyMedicationCatalogPage";

const mockUseAuth = vi.fn();

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("@/hooks/auth/useWorkspaceContext", () => ({
  usePharmacyOperationalApi: () => ({
    enabled: false,
    bootstrapping: false,
    needsPharmacyWorkspace: false,
  }),
}));

vi.mock("@/hooks/auth/useAutoPharmacyOperationalWorkspace", () => ({
  useAutoPharmacyOperationalWorkspace: () => {},
  usePharmacyWorkspaceQueryScope: () => null,
}));

vi.mock("@/services/pharmacyMedicationCatalogApi", () => ({
  searchPharmacyMedicationCatalog: vi.fn(),
}));

function renderAccess(role: string | null) {
  mockUseAuth.mockReturnValue({
    isAuthenticated: role !== null,
    isLoading: false,
    profile: role ? { role } : null,
  });

  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/pharmacy/medication-catalog"]}>
        <Routes>
          <Route
            path="/pharmacy/medication-catalog"
            element={
              <ProtectedRoute
                allowedRoles={["pharmacist", "pharmacy_owner"]}
                showUnauthorizedPage
              >
                <PharmacyMedicationCatalogBrowsePage />
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<div data-testid="login-page" />} />
          <Route path="/unauthorized" element={<div data-testid="unauthorized-page" />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("medication databank access", () => {
  it("allows pharmacist to view shared-shell databank", () => {
    renderAccess("pharmacist");
    expect(screen.getByText("Medication databank")).toBeTruthy();
  });

  it("blocks patient role", () => {
    renderAccess("patient");
    expect(screen.queryByText("Medication databank")).toBeNull();
    expect(screen.getByText("Access Denied")).toBeTruthy();
  });

  it("blocks doctor role", () => {
    renderAccess("doctor");
    expect(screen.queryByText("Medication databank")).toBeNull();
    expect(screen.getByText("Access Denied")).toBeTruthy();
  });
});
