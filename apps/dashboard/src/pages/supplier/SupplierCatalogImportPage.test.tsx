/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockImport = vi.fn();
vi.mock("@/services/supplierCatalogImportApi", () => ({
  importSupplierCatalog: (...args: unknown[]) => mockImport(...args),
}));

const mockUseAuth = vi.fn();
vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

import SupplierCatalogImportPage from "./SupplierCatalogImportPage";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SupplierCatalogImportPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("SupplierCatalogImportPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({ userRole: "supplier_admin" });
    mockImport.mockResolvedValue({
      inserted: 1,
      updated: 0,
      skipped: 0,
      rejected: 0,
      errors: [],
    });
  });

  it("renders import JSON controls", () => {
    renderPage();
    expect(screen.getByTestId("supplier-import-json")).toBeTruthy();
    expect(screen.getByTestId("supplier-import-apply")).toBeTruthy();
  });

  it("shows JSON parse validation errors", async () => {
    const user = userEvent.setup();
    renderPage();
    const input = screen.getByTestId("supplier-import-json");
    await user.clear(input);
    await user.paste("{invalid");
    await user.click(screen.getByTestId("supplier-import-apply"));
    expect(screen.getByTestId("import-parse-error")).toBeTruthy();
  });

  it("shows successful import stats", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId("supplier-import-apply"));
    expect(await screen.findByTestId("supplier-import-stats")).toBeTruthy();
    expect(screen.getByText("Inserted: 1")).toBeTruthy();
  });
});

