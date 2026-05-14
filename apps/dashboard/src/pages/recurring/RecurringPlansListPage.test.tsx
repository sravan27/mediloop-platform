/* @vitest-environment jsdom */
/**
 * Frontend PR 3 — render guard for the recurring plans list page.
 *
 *   - patient role: heading + empty-state copy are the supportive
 *     variants
 *   - prescriber role: heading is the analytical variant
 *   - happy-path with data: renders the plan row + links to
 *     `/adherence/:planId`
 *   - the rendered DOM never contains a banned term
 *
 * The test mocks `useAuth`, the API client, and `ProtectedRoute` so
 * we don't need a real Recoil store or backend.
 */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { BANNED_TERMS } from "@/lib/adherence/adherenceCopy";

vi.mock("@/components/routing/ProtectedRoute", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const mockUseAuth = vi.fn();
vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

const mockListRecurringPlans = vi.fn();
vi.mock("@/services/recurringApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/recurringApi")
  >("@/services/recurringApi");
  return {
    ...actual,
    listRecurringPlans: (...args: unknown[]) => mockListRecurringPlans(...args),
  };
});

import RecurringPlansListPage from "./RecurringPlansListPage";

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/recurring-prescriptions"]}>
        <Routes>
          <Route
            path="/recurring-prescriptions"
            element={<RecurringPlansListPage />}
          />
          <Route
            path="/adherence/:planId"
            element={<div>adherence detail stub</div>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function planFixture(id: string) {
  return {
    id,
    prescriptionId: "rx-1",
    prescriptionItemId: "it-1",
    patientId: "pt-1",
    cycleType: "monthly" as const,
    cycleDays: null,
    totalAllowedRefills: 6,
    refillsUsed: 2,
    startDate: "2026-05-01",
    endDate: null,
    nextEligibleRefillDate: "2026-06-01",
    status: "active" as const,
    requiresDoctorApprovalEachTime: true,
    notes: null,
    createdAt: "2026-05-01T00:00:00.000Z",
    updatedAt: "2026-05-01T00:00:00.000Z",
  };
}

describe("RecurringPlansListPage", () => {
  it("patient view: shows supportive heading and patient empty-state copy", async () => {
    mockUseAuth.mockReturnValue({ userRole: "patient" });
    mockListRecurringPlans.mockResolvedValue([]);
    renderPage();
    expect(screen.getByText(/Your recurring prescriptions/i))
      .toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText(/No recurring prescriptions yet/i))
        .toBeInTheDocument()
    );
  });

  it("doctor view: shows analytical heading", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor" });
    mockListRecurringPlans.mockResolvedValue([]);
    renderPage();
    expect(screen.getByRole("heading", { name: /^Recurring prescriptions$/i }))
      .toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText(/No recurring plans in this workspace/i))
        .toBeInTheDocument()
    );
  });

  it("renders a plan row with status badge + 'Open' link", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor" });
    mockListRecurringPlans.mockResolvedValue([planFixture("plan-abc")]);
    renderPage();
    await waitFor(() => {
      const links = screen.getAllByRole("link", { name: /Open/i });
      const open = links.find(
        (a) => (a as HTMLAnchorElement).getAttribute("href") ===
          "/adherence/plan-abc",
      );
      expect(open).toBeDefined();
    });
  });

  it("rendered DOM never contains a banned term", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor" });
    mockListRecurringPlans.mockResolvedValue([planFixture("p1")]);
    const { container } = renderPage();
    await waitFor(() => screen.getByText(/Refills used/i));
    const haystack = (container.textContent ?? "").toLowerCase();
    for (const term of BANNED_TERMS) {
      expect(haystack.includes(term.toLowerCase())).toBe(false);
    }
  });
});
