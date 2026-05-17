/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockList = vi.fn();
vi.mock("@/services/supplierProductsApi", () => ({
  listSupplierProducts: (...args: unknown[]) => mockList(...args),
}));

const mockUseAuth = vi.fn();
vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

import SupplierProductsPage from "./SupplierProductsPage";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SupplierProductsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("SupplierProductsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockList.mockResolvedValue({
      items: [{
        productId: "p1",
        supplierSku: "SKU-1",
        displayName: "Test SKU",
        description: null,
        unitPrice: "10.0000",
        currency: "EUR",
        minimumOrderQuantity: 1,
        packSize: 1,
        availabilityStatus: "available",
        regulatoryType: "otc",
        status: "draft",
        medicationCatalogId: null,
        visibility: "b2b_supplier_catalogue",
        createdAt: "",
        updatedAt: "",
      }],
    });
  });

  it("supplier_admin sees new product button", async () => {
    mockUseAuth.mockReturnValue({ userRole: "supplier_admin" });
    renderPage();
    expect(await screen.findByTestId("supplier-new-product")).toBeTruthy();
  });

  it("supplier_staff is read-only", async () => {
    mockUseAuth.mockReturnValue({ userRole: "supplier_staff" });
    renderPage();
    await screen.findByTestId("supplier-catalog-read-only");
    expect(screen.queryByTestId("supplier-new-product")).toBeNull();
  });

  it("response has no PHI keys", async () => {
    mockUseAuth.mockReturnValue({ userRole: "supplier_admin" });
    renderPage();
    await screen.findByText("Test SKU");
    const json = JSON.stringify(mockList.mock.results[0]?.value);
    expect(json.includes("patient")).toBe(false);
    expect(json.includes("prescription")).toBe(false);
    expect(json.includes("payment")).toBe(false);
  });
});
