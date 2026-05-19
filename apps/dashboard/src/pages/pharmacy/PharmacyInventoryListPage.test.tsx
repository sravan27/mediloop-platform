/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/components/routing/ProtectedRoute", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/layout/PharmacistLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/hooks/auth/useWorkspaceContext", () => ({
  usePharmacyApiEnabled: () => true,
}));

vi.mock("@/services/pharmacyInventoryApi", () => ({
  listPharmacyStock: vi.fn().mockResolvedValue({ items: [] }),
}));

import PharmacyInventoryListPage from "./PharmacyInventoryListPage";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PharmacyInventoryListPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PharmacyInventoryListPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows read-only inventory copy without marketplace purchase CTAs", async () => {
    renderPage();
    expect(
      await screen.findByRole("heading", { name: /pharmacy inventory/i }),
    ).toBeTruthy();
    expect(screen.getByText(/select a row/i)).toBeTruthy();
    expect(screen.queryByText(/add to cart/i)).toBeNull();
    expect(screen.queryByText(/buy now/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /checkout/i })).toBeNull();
    expect(screen.queryByText(/start preparation/i)).toBeNull();
  });
});
