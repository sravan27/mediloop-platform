/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SupplierApplicationsPage from "./SupplierApplicationsPage";

const mockList = vi.fn();
vi.mock("@/services/superadminSupplierApplicationsApi", () => ({
  listSuperadminSupplierApplications: (...args: unknown[]) => mockList(...args),
}));

describe("SupplierApplicationsPage", () => {
  it("renders list rows and status badges", async () => {
    mockList.mockResolvedValue([{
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
      status: "submitted",
      reviewNote: null,
      createdSupplierTenantId: null,
      pendingAdminInviteEmail: null,
      createdAt: "2026-01-01T00:00:00.000Z",
    }]);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <SupplierApplicationsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText("Acme")).toBeTruthy();
    expect(await screen.findByText("Submitted")).toBeTruthy();
  });
});
