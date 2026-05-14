/* @vitest-environment jsdom */
/**
 * Frontend PR 9 — `/adherence/:planId` dose-confirmation integration.
 *
 *   - Patient: sees the log card AND the read-only timeline.
 *   - Prescriber (doctor / vet / superadmin): sees ONLY the timeline
 *     (no log card; log is patient-owned).
 *   - The "Dose confirmations are not included in the adherence
 *     score yet." disclaimer is rendered for both audiences.
 *   - Pharmacist + delivery_provider would be redirected by
 *     `ProtectedRoute`; even if the route ever leaks, the dose
 *     timeline component itself collapses to null for those roles
 *     (covered separately in `DoseConfirmationTimelineCard.test.tsx`).
 *   - The page never renders BANNED_TERMS even with rich dose data.
 */
import React from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { BANNED_TERMS } from "@/lib/adherence/adherenceCopy";

beforeAll(() => {
  (globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver =
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
});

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
const mockListDose = vi.fn();
const mockCreateDose = vi.fn();
vi.mock("@/services/adherenceApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/adherenceApi")
  >("@/services/adherenceApi");
  return {
    ...actual,
    getLatestSnapshot: (...args: unknown[]) => mockGetLatest(...args),
    listSnapshotHistory: (...args: unknown[]) => mockListHistory(...args),
    listDoseConfirmations: (...args: unknown[]) => mockListDose(...args),
    createDoseConfirmation: (...args: unknown[]) => mockCreateDose(...args),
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

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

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

function snapshotFixture() {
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
    adherenceRiskLevel: "green" as const,
    componentsJson: {
      componentsPresent: ["timing", "completion"] as ("timing" | "completion")[],
      components: {},
      weightsApplied: { timing: 0.4, completion: 0.6 },
    },
    isPrn: false,
    severeRiskTriggered: false,
    windowStartDate: "2026-04-01",
    windowEndDate: "2026-05-01",
    createdAt: "2026-05-13T00:00:00.000Z",
  };
}

function doseFixture(action: string = "taken", note: string | null = null) {
  return {
    id: `dc-${action}`,
    recurringPlanId: "plan-abc",
    prescriptionItemId: "it-1",
    patientId: "pt-1",
    animalId: null,
    scheduledAt: null,
    confirmedAt: "2026-05-14T10:00:00.000Z",
    action,
    note,
    source: "patient_app",
    createdAt: "2026-05-14T10:00:00.000Z",
  };
}

describe("AdherenceDetailPage — PR 9 dose confirmation panels", () => {
  it("renders both the log card AND timeline for a patient", async () => {
    mockUseAuth.mockReturnValue({ userRole: "patient" });
    mockGetRecurringPlan.mockResolvedValue(planFixture());
    mockGetLatest.mockResolvedValue(snapshotFixture());
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([]);
    mockListDose.mockResolvedValue([doseFixture("taken", "felt fine")]);

    renderPage();
    await waitFor(() => screen.getByTestId("dose-confirmation-log-card"));
    expect(screen.getByTestId("dose-log-open")).toBeTruthy();
    expect(screen.getByTestId("dose-confirmation-timeline")).toBeTruthy();
  });

  it("renders the timeline but NOT the log card for a prescriber (read-only)", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor" });
    mockGetRecurringPlan.mockResolvedValue(planFixture());
    mockGetLatest.mockResolvedValue(snapshotFixture());
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([]);
    mockListDose.mockResolvedValue([doseFixture("skipped")]);

    renderPage();
    await waitFor(() => screen.getByTestId("dose-confirmation-timeline"));
    expect(screen.queryByTestId("dose-confirmation-log-card")).toBeNull();
    expect(screen.queryByTestId("dose-log-open")).toBeNull();
  });

  it("renders the score disclaimer for both patient and prescriber views", async () => {
    for (const role of ["patient", "doctor"]) {
      mockUseAuth.mockReturnValue({ userRole: role });
      mockGetRecurringPlan.mockResolvedValue(planFixture());
      mockGetLatest.mockResolvedValue(snapshotFixture());
      mockListHistory.mockResolvedValue([]);
      mockListRefills.mockResolvedValue([]);
      mockListDose.mockResolvedValue([doseFixture("taken")]);

      const { unmount } = renderPage();
      await waitFor(() => screen.getByTestId("dose-confirmation-timeline"));
      const txt = screen.getByTestId("dose-timeline-score-disclaimer")
        .textContent ?? "";
      expect(txt).toMatch(/not included in the adherence score/i);
      unmount();
    }
  });

  it("never renders BANNED_TERMS with a rich dose log", async () => {
    mockUseAuth.mockReturnValue({ userRole: "patient" });
    mockGetRecurringPlan.mockResolvedValue(planFixture());
    mockGetLatest.mockResolvedValue(snapshotFixture());
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([]);
    mockListDose.mockResolvedValue([
      doseFixture("taken"),
      doseFixture("skipped"),
      doseFixture("snoozed"),
      doseFixture("side_effect", "had a mild headache"),
      doseFixture("ran_out"),
      doseFixture("paused_by_doctor"),
      doseFixture("other"),
    ]);

    const { container } = renderPage();
    await waitFor(() => screen.getByTestId("dose-confirmation-timeline"));
    const haystack = (container.textContent ?? "").toLowerCase();
    for (const t of BANNED_TERMS) {
      expect(haystack.includes(t.toLowerCase())).toBe(false);
    }
  });

  it("does not call the dose API for non-viewer roles (defence in depth)", async () => {
    // ProtectedRoute is mocked through; this simulates a future
    // regression where a pharmacist somehow lands on this page.
    // The query must NOT fire for them (it's gated by isDoseViewer)
    // so the read endpoint never gets pinged.
    mockUseAuth.mockReturnValue({ userRole: "pharmacist" });
    mockGetRecurringPlan.mockResolvedValue(planFixture());
    mockGetLatest.mockResolvedValue(snapshotFixture());
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([]);
    mockListDose.mockReset();

    renderPage();
    await waitFor(() => screen.getByTestId("adherence-latest"));
    expect(mockListDose).not.toHaveBeenCalled();
    expect(screen.queryByTestId("dose-confirmation-timeline")).toBeNull();
    expect(screen.queryByTestId("dose-confirmation-log-card")).toBeNull();
  });
});
