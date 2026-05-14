/* @vitest-environment jsdom */
/**
 * Frontend PR 8 — `/adherence/:planId` write-action integration tests.
 *
 *   - doctor + active plan      → plan action panel visible with the
 *                                 correct subset of CTAs (Pause + End
 *                                 + Cancel)
 *   - patient + active plan     → no plan action panel, no refill CTAs
 *   - doctor + pending refill   → refill row shows Approve + Reject;
 *                                 clicking Approve calls the API +
 *                                 invalidates the timeline
 *   - global no-leakage         → no payment / pharmacy basket /
 *                                 package / delivery / QR / official
 *                                 prescription / adherence-accusation
 *                                 wording in the rendered DOM
 *
 * Side effects (mutations) are mocked at the service layer; we do
 * NOT exercise the existing PR 3 read-only assertions again here.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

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
const mockApprove = vi.fn();
const mockReject = vi.fn();
const mockPause = vi.fn();
const mockResume = vi.fn();
const mockEnd = vi.fn();
const mockCancel = vi.fn();
vi.mock("@/services/recurringApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/recurringApi")>(
    "@/services/recurringApi",
  );
  return {
    ...actual,
    listRefillRequests: (...args: unknown[]) => mockListRefills(...args),
    approveRefillRequest: (...args: unknown[]) => mockApprove(...args),
    rejectRefillRequest: (...args: unknown[]) => mockReject(...args),
    pauseRecurringPlan: (...args: unknown[]) => mockPause(...args),
    resumeRecurringPlan: (...args: unknown[]) => mockResume(...args),
    endRecurringPlan: (...args: unknown[]) => mockEnd(...args),
    cancelRecurringPlan: (...args: unknown[]) => mockCancel(...args),
  };
});

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import AdherenceDetailPage from "./AdherenceDetailPage";

function renderPage(planId = "plan-abc") {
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

function planFixture(status: "active" | "paused" | "ended" | "cancelled" = "active") {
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
    status,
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

function pendingRefill() {
  return {
    id: "refill-1",
    recurringPlanId: "plan-abc",
    prescriptionItemId: "it-1",
    patientId: "pt-1",
    triggeredBy: "patient" as const,
    status: "pending_doctor_approval" as const,
    pharmacyTenantId: "ph-1",
    resultingOrderId: null,
    doctorDecisionUserId: null,
    doctorDecisionAt: null,
    doctorRejectionReason: null,
    createdAt: "2026-05-10T00:00:00.000Z",
    updatedAt: "2026-05-10T00:00:00.000Z",
  };
}

const FORBIDDEN_LEAKS =
  /\bpay\b|\bpayment\b|\bcheckout\b|\bpharmacy basket\b|\bpackage\b|\bdelivery\b|\bqr code\b|official prescription|non[- ]compliant|missed medication/i;

beforeEach(() => {
  cleanup();
  mockUseAuth.mockReset();
  mockGetRecurringPlan.mockReset();
  mockGetLatest.mockReset();
  mockListHistory.mockReset();
  mockListRefills.mockReset();
  mockApprove.mockReset();
  mockReject.mockReset();
  mockPause.mockReset();
  mockResume.mockReset();
  mockEnd.mockReset();
  mockCancel.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("AdherenceDetailPage — PR 8 action wiring", () => {
  it("doctor sees the plan action panel with Pause/End/Cancel for active plans", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor" });
    mockGetRecurringPlan.mockResolvedValue(planFixture("active"));
    mockGetLatest.mockResolvedValue(snapshotFixture());
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([]);

    renderPage();
    await waitFor(() => screen.getByTestId("plan-actions-panel"));
    expect(screen.getByTestId("plan-action-pause")).toBeTruthy();
    expect(screen.getByTestId("plan-action-end")).toBeTruthy();
    expect(screen.getByTestId("plan-action-cancel")).toBeTruthy();
    expect(screen.queryByTestId("plan-action-resume")).toBeNull();
    expect(document.body.textContent ?? "").not.toMatch(FORBIDDEN_LEAKS);
  });

  it("paused plan shows Resume + End + Cancel, never Pause", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor" });
    mockGetRecurringPlan.mockResolvedValue(planFixture("paused"));
    mockGetLatest.mockResolvedValue(snapshotFixture());
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([]);

    renderPage();
    await waitFor(() => screen.getByTestId("plan-actions-panel"));
    expect(screen.getByTestId("plan-action-resume")).toBeTruthy();
    expect(screen.queryByTestId("plan-action-pause")).toBeNull();
  });

  it("patient sees the plan but NEVER a plan action panel or refill CTAs", async () => {
    mockUseAuth.mockReturnValue({ userRole: "patient" });
    mockGetRecurringPlan.mockResolvedValue(planFixture("active"));
    mockGetLatest.mockResolvedValue(snapshotFixture());
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([pendingRefill()]);

    renderPage();
    await waitFor(() => screen.getByTestId("refill-timeline"));
    expect(screen.queryByTestId("plan-actions-panel")).toBeNull();
    expect(screen.queryByTestId("refill-approve")).toBeNull();
    expect(screen.queryByTestId("refill-reject-open")).toBeNull();
    expect(document.body.textContent ?? "").not.toMatch(FORBIDDEN_LEAKS);
  });

  it("doctor + pending refill → Approve + Reject visible inline; Approve calls the API", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor" });
    mockGetRecurringPlan.mockResolvedValue(planFixture("active"));
    mockGetLatest.mockResolvedValue(snapshotFixture());
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([pendingRefill()]);
    mockApprove.mockResolvedValue({ ...pendingRefill(), status: "approved" });

    renderPage();
    await waitFor(() => screen.getByTestId("refill-approve"));
    expect(screen.getByTestId("refill-reject-open")).toBeTruthy();

    fireEvent.click(screen.getByTestId("refill-approve"));
    await waitFor(() => {
      expect(mockApprove).toHaveBeenCalledWith("refill-1");
    });
  });

  it("doctor + sent_to_pharmacy refill → NO Approve / Reject row (terminal)", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor" });
    mockGetRecurringPlan.mockResolvedValue(planFixture("active"));
    mockGetLatest.mockResolvedValue(snapshotFixture());
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([
      { ...pendingRefill(), status: "sent_to_pharmacy" as const },
    ]);

    renderPage();
    await waitFor(() => screen.getByTestId("refill-timeline"));
    expect(screen.queryByTestId("refill-approve")).toBeNull();
    expect(screen.queryByTestId("refill-reject-open")).toBeNull();
  });

  it("doctor on an ended plan sees NO plan action panel", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor" });
    mockGetRecurringPlan.mockResolvedValue(planFixture("ended"));
    mockGetLatest.mockResolvedValue(snapshotFixture());
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([]);

    renderPage();
    await waitFor(() => screen.getByTestId("refill-timeline"));
    expect(screen.queryByTestId("plan-actions-panel")).toBeNull();
  });

  it("approve success copy goes through the success toast", async () => {
    const { toast } = await import("sonner");
    mockUseAuth.mockReturnValue({ userRole: "doctor" });
    mockGetRecurringPlan.mockResolvedValue(planFixture("active"));
    mockGetLatest.mockResolvedValue(snapshotFixture());
    mockListHistory.mockResolvedValue([]);
    mockListRefills.mockResolvedValue([pendingRefill()]);
    mockApprove.mockResolvedValue({ ...pendingRefill(), status: "approved" });

    renderPage();
    await waitFor(() => screen.getByTestId("refill-approve"));
    fireEvent.click(screen.getByTestId("refill-approve"));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalled();
      const arg = (vi.mocked(toast.success).mock.calls[0]?.[0] ?? "") as string;
      expect(arg).toMatch(/sent to pharmacy/i);
    });
  });
});
