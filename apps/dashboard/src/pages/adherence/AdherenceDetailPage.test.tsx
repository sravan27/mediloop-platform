/* @vitest-environment jsdom */
/**
 * Frontend PR 3 — render guard for the adherence detail page.
 *
 *   - Renders the latest snapshot scores + audited refill-only note
 *     when componentsPresent = ["timing", "completion"].
 *   - Renders the refill timeline with audited refill-status copy.
 *   - The §11.2 severe-risk panel is DOCTOR-ONLY:
 *       * shown when (role=doctor) && severeRiskTriggered
 *       * NEVER shown to a patient, even when severeRiskTriggered
 *   - Renders snapshot history when the history endpoint returns rows.
 *   - The rendered DOM never contains a banned term.
 *
 * `useAuth`, the API clients, and `ProtectedRoute` are all mocked so
 * we don't need a real Recoil store or backend.
 */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import {
  BANNED_TERMS,
  REFILL_ONLY_NOTE,
  REFILL_REQUEST_COPY,
  SEVERE_RISK_COPY,
} from "@/lib/adherence/adherenceCopy";

vi.mock("@/components/routing/ProtectedRoute", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const mockUseAuth = vi.fn();
vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

const mockGetRecurringPlan = vi.fn();
vi.mock("@/services/prescriptionsApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/prescriptionsApi")
  >("@/services/prescriptionsApi");
  return {
    ...actual,
    getRecurringPlan: (...args: unknown[]) => mockGetRecurringPlan(...args),
  };
});

const mockGetLatest = vi.fn();
const mockListHistory = vi.fn();
vi.mock("@/services/adherenceApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/adherenceApi")
  >("@/services/adherenceApi");
  return {
    ...actual,
    getLatestSnapshot: (...args: unknown[]) => mockGetLatest(...args),
    listSnapshotHistory: (...args: unknown[]) => mockListHistory(...args),
  };
});

const mockListRefills = vi.fn();
vi.mock("@/services/recurringApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/recurringApi")
  >("@/services/recurringApi");
  return {
    ...actual,
    listRefillRequests: (...args: unknown[]) => mockListRefills(...args),
  };
});

import AdherenceDetailPage from "./AdherenceDetailPage";

function renderPage(planId: string = "plan-abc") {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/adherence/${planId}`]}>
        <Routes>
          <Route path="/adherence/:planId" element={<AdherenceDetailPage />} />
          <Route
            path="/recurring-prescriptions"
            element={<div>list stub</div>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function planFixture() {
  return {
    id: "plan-abc",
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

function snapshotFixture(opts: { severe?: boolean } = {}) {
  return {
    id: "s1",
    recurringPlanId: "plan-abc",
    prescriptionId: "rx-1",
    prescriptionItemId: "it-1",
    patientId: "pt-1",
    animalId: null,
    triggeredByEvent: "delivery.completed" as const,
    triggeredByOutboxId: null,
    consecutiveLowCycles: 0,
    refillTimingScore: 90,
    refillCompletionScore: 100,
    doseConfirmationScore: null,
    clinicalSignalScore: null,
    adherenceScore: 96,
    adherenceRiskLevel: opts.severe ? ("red" as const) : ("green" as const),
    componentsJson: {
      componentsPresent: ["timing", "completion"] as ("timing" | "completion")[],
      components: {},
      weightsApplied: { timing: 0.4, completion: 0.6 },
    },
    isPrn: false,
    severeRiskTriggered: !!opts.severe,
    windowStartDate: "2026-04-01",
    windowEndDate: "2026-05-01",
    createdAt: "2026-05-13T00:00:00.000Z",
  };
}

function refillFixture() {
  return {
    id: "r1",
    recurringPlanId: "plan-abc",
    prescriptionItemId: "it-1",
    patientId: "pt-1",
    triggeredBy: "patient" as const,
    status: "approved" as const,
    pharmacyTenantId: "ph-1",
    resultingOrderId: null,
    doctorDecisionUserId: "dr-1",
    doctorDecisionAt: "2026-05-10T00:00:00.000Z",
    doctorRejectionReason: null,
    createdAt: "2026-05-10T00:00:00.000Z",
    updatedAt: "2026-05-10T00:00:00.000Z",
  };
}

describe("AdherenceDetailPage", () => {
  it("renders the audited 'refill-only' note when components are timing+completion", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor" });
    mockGetRecurringPlan.mockResolvedValue(planFixture());
    mockGetLatest.mockResolvedValue(snapshotFixture());
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([]);

    renderPage();
    await waitFor(() => screen.getByTestId("adherence-latest"));
    expect(screen.getByText(REFILL_ONLY_NOTE)).toBeInTheDocument();
  });

  it("renders the refill timeline with audited refill-status copy", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor" });
    mockGetRecurringPlan.mockResolvedValue(planFixture());
    mockGetLatest.mockResolvedValue(snapshotFixture());
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([refillFixture()]);

    renderPage();
    await waitFor(() => screen.getByTestId("refill-timeline"));
    expect(
      screen.getByText(REFILL_REQUEST_COPY.approved.label),
    ).toBeInTheDocument();
  });

  it("severe-risk signal is shown to the doctor when triggered", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor" });
    mockGetRecurringPlan.mockResolvedValue(planFixture());
    mockGetLatest.mockResolvedValue(snapshotFixture({ severe: true }));
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([]);

    renderPage();
    await waitFor(() => screen.getByTestId("severe-risk-signal"));
    expect(screen.getByText(SEVERE_RISK_COPY.label)).toBeInTheDocument();
  });

  it("severe-risk signal is NEVER shown to the patient, even when triggered", async () => {
    mockUseAuth.mockReturnValue({ userRole: "patient" });
    mockGetRecurringPlan.mockResolvedValue(planFixture());
    mockGetLatest.mockResolvedValue(snapshotFixture({ severe: true }));
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([]);

    renderPage();
    await waitFor(() => screen.getByTestId("adherence-latest"));
    expect(screen.queryByTestId("severe-risk-signal")).toBeNull();
  });

  it("renders snapshot history when the endpoint returns rows", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor" });
    mockGetRecurringPlan.mockResolvedValue(planFixture());
    mockGetLatest.mockResolvedValue(snapshotFixture());
    mockListHistory.mockResolvedValue([
      { ...snapshotFixture(), id: "s-old-1", createdAt: "2026-04-01T00:00:00.000Z" },
      { ...snapshotFixture(), id: "s-old-2", createdAt: "2026-03-01T00:00:00.000Z" },
    ]);
    mockListRefills.mockResolvedValue([]);

    renderPage();
    await waitFor(() => screen.getByTestId("adherence-history"));
    const card = screen.getByTestId("adherence-history");
    expect(card.querySelector("[data-snapshot-id='s-old-1']")).not.toBeNull();
    expect(card.querySelector("[data-snapshot-id='s-old-2']")).not.toBeNull();
  });

  it("rendered DOM never contains a banned term — across patient + doctor + severe permutations", async () => {
    const permutations = [
      { role: "patient", severe: false },
      { role: "patient", severe: true },
      { role: "doctor", severe: false },
      { role: "doctor", severe: true },
    ] as const;
    for (const p of permutations) {
      mockUseAuth.mockReturnValue({ userRole: p.role });
      mockGetRecurringPlan.mockResolvedValue(planFixture());
      mockGetLatest.mockResolvedValue(snapshotFixture({ severe: p.severe }));
      mockListHistory.mockResolvedValue([]);
      mockListRefills.mockResolvedValue([refillFixture()]);

      const { container, unmount } = renderPage();
      await waitFor(() => screen.getByTestId("adherence-latest"));
      const haystack = (container.textContent ?? "").toLowerCase();
      for (const term of BANNED_TERMS) {
        expect(haystack.includes(term.toLowerCase())).toBe(false);
      }
      unmount();
    }
  });
});
