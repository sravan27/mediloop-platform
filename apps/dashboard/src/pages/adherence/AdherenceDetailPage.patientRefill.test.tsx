/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/components/routing/ProtectedRoute", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({ userRole: "patient" }),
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

vi.mock("@/services/adherenceApi", () => ({
  getLatestSnapshot: () => Promise.resolve(null),
  listSnapshotHistory: () => Promise.resolve([]),
  listDoseConfirmations: () => Promise.resolve([]),
}));

vi.mock("@/services/recurringApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/recurringApi")>(
    "@/services/recurringApi",
  );
  return {
    ...actual,
    listRefillRequests: () => Promise.resolve([]),
    createPatientRefillRequest: vi.fn(),
  };
});

import AdherenceDetailPage from "./AdherenceDetailPage";

describe("AdherenceDetailPage patient refill UX", () => {
  it("renders patient refill reminder card for patients", async () => {
    mockGetRecurringPlan.mockResolvedValue({
      id: "plan-abc",
      prescriptionId: "rx-1",
      prescriptionItemId: "item-1",
      patientId: "patient-1",
      cycleType: "monthly",
      cycleDays: null,
      totalAllowedRefills: 6,
      refillsUsed: 1,
      startDate: "2026-05-01",
      endDate: null,
      nextEligibleRefillDate: "2026-06-01",
      status: "active",
      requiresDoctorApprovalEachTime: true,
      notes: null,
      createdAt: "2026-05-01T00:00:00.000Z",
      updatedAt: "2026-05-01T00:00:00.000Z",
      reminderVisibility: {
        reminderDueSoon: true,
        manualReviewRequired: false,
        lastReminderSentAt: null,
        nextRefillDueDate: "2026-05-22",
        estimatedRunOutDate: "2026-05-28",
        schedulingConfidence: "medium",
      },
      schedulingHint: {
        nextRefillDueDate: "2026-05-22",
        estimatedRunOutDate: "2026-05-28",
        confidence: "medium",
        reasonCodes: [],
        manualReviewRequired: false,
        unitsPerDay: 1,
        daysSupply: 30,
        reminderBufferDays: 5,
        nextCycleEligibleDate: null,
      },
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/adherence/plan-abc"]}>
          <Routes>
            <Route path="/adherence/:planId" element={<AdherenceDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("patient-refill-reminder")).toBeTruthy();
      expect(screen.getByTestId("request-refill-cta")).toBeTruthy();
    });
  });
});
