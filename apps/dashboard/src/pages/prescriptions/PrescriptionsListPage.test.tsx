/* @vitest-environment jsdom */
/**
 * Frontend PR 4 — render guard for the "Create prescription" CTA.
 *
 * The list page predates PR 4 (it shipped read-only in PR 1) but the
 * CTA target was pointing at the legacy `/create-prescription` page.
 * We now expect every CTA on this page to navigate to the new
 * `/prescriptions/new` route so the modern draft flow takes over.
 */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/components/routing/ProtectedRoute", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const mockListPrescriptions = vi.fn();
vi.mock("@/services/prescriptionsApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/prescriptionsApi")
  >("@/services/prescriptionsApi");
  return {
    ...actual,
    listPrescriptions: (...a: unknown[]) => mockListPrescriptions(...a),
  };
});

import PrescriptionsListPage from "./PrescriptionsListPage";

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/prescriptions"]}>
        <Routes>
          <Route path="/prescriptions" element={<PrescriptionsListPage />} />
          <Route
            path="/prescriptions/new"
            element={<div>new draft page</div>}
          />
          <Route
            path="/create-prescription"
            element={<div>legacy create page</div>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PrescriptionsListPage — Create prescription CTA", () => {
  it("navigates the header CTA to /prescriptions/new (not the legacy route)", async () => {
    mockListPrescriptions.mockResolvedValue({ items: [], nextCursor: null });
    renderPage();

    await waitFor(() =>
      expect(screen.getByTestId("cta-new-prescription")).toBeInTheDocument()
    );

    fireEvent.click(screen.getByTestId("cta-new-prescription"));
    await waitFor(() => {
      expect(screen.getByText("new draft page")).toBeInTheDocument();
    });
    expect(screen.queryByText("legacy create page")).toBeNull();
  });

  it("navigates the empty-state CTA to /prescriptions/new", async () => {
    mockListPrescriptions.mockResolvedValue({ items: [], nextCursor: null });
    renderPage();

    await waitFor(() =>
      expect(
        screen.getByTestId("cta-new-prescription-empty"),
      ).toBeInTheDocument()
    );
    fireEvent.click(screen.getByTestId("cta-new-prescription-empty"));
    await waitFor(() => {
      expect(screen.getByText("new draft page")).toBeInTheDocument();
    });
  });
});
