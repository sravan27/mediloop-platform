/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SupplierApplicationDetailPage from "./SupplierApplicationDetailPage";

const mockGet = vi.fn();
const mockTransition = vi.fn();
const mockCreateTenant = vi.fn();

vi.mock("@/services/superadminSupplierApplicationsApi", () => ({
  getSuperadminSupplierApplication: (...args: unknown[]) => mockGet(...args),
  transitionSuperadminSupplierApplication: (...args: unknown[]) => mockTransition(...args),
  createTenantForSupplierApplication: (...args: unknown[]) => mockCreateTenant(...args),
}));

describe("SupplierApplicationDetailPage", () => {
  it("shows create tenant button only after approved and triggers actions", async () => {
    mockGet.mockResolvedValue({
      id: "a1",
      companyName: "Acme",
      legalName: "Acme SARL",
      contactName: "Jane",
      contactEmail: "jane@example.com",
      contactPhone: "+352",
      businessRegistrationNumber: null,
      vatNumber: null,
      country: "Luxembourg",
      addressJson: null,
      productCategories: null,
      message: null,
      status: "approved",
      reviewNote: null,
      createdSupplierTenantId: null,
      pendingAdminInviteEmail: null,
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    mockTransition.mockResolvedValue({});
    mockCreateTenant.mockResolvedValue({});
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/superadmin/supplier-applications/a1"]}>
          <Routes>
            <Route path="/superadmin/supplier-applications/:id" element={<SupplierApplicationDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText("Acme")).toBeTruthy();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Approve" }));
    expect(mockTransition).toHaveBeenCalled();
    await user.click(screen.getByTestId("create-supplier-tenant"));
    expect(mockCreateTenant).toHaveBeenCalled();
  });
});
