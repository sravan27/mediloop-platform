/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/components/routing/ProtectedRoute", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: vi.fn(),
}));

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

vi.mock("@/services/pharmacySupplierApi", () => ({
  listReorderProposals: vi.fn().mockResolvedValue({ items: [] }),
  approveReorderProposal: vi.fn(),
  rejectReorderProposal: vi.fn(),
}));

import PharmacyReorderProposalsPage from "./PharmacyReorderProposalsPage";
import { useAuth } from "@/hooks/auth/useAuth";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PharmacyReorderProposalsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PharmacyReorderProposalsPage", () => {
  beforeEach(() => {
    vi.mocked(useAuth).mockReturnValue({
      userRole: "pharmacist",
      isAuthenticated: true,
      isLoading: false,
      permissions: [],
      hasPermission: () => false,
      user: null,
      profile: null,
      isPharmacist: true,
    });
  });

  it("shows read-only banner for pharmacists", async () => {
    renderPage();
    expect(
      await screen.findByText(/read-only access/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^approve$/i })).toBeNull();
  });

  it("does not show pharmacist read-only banner for owners", async () => {
    vi.mocked(useAuth).mockReturnValue({
      userRole: "pharmacy_owner",
      isAuthenticated: true,
      isLoading: false,
      permissions: [],
      hasPermission: () => true,
      user: null,
      profile: null,
      isPharmacist: true,
    });
    renderPage();
    await screen.findByRole("heading", { name: /reorder proposals/i });
    expect(screen.queryByText(/read-only access/i)).toBeNull();
  });
});
