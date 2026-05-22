/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/components/routing/ProtectedRoute", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const mockList = vi.fn();
vi.mock("@/services/refillReviewApi", () => ({
  listRefillReviewQueue: (...args: unknown[]) => mockList(...args),
}));

import DoctorRefillRequestsPage from "./DoctorRefillRequestsPage";

describe("DoctorRefillRequestsPage", () => {
  it("renders refill review queue with structured dosage context", async () => {
    mockList.mockResolvedValue([
      {
        request: {
          id: "req-1",
          recurringPlanId: "plan-1",
          prescriptionItemId: "item-1",
          patientId: "pat-1",
          triggeredBy: "patient",
          status: "pending_doctor_approval",
          reviewStatus: "follow_up_requested",
          reviewNote: "Call before approving",
          reviewedAt: "2026-05-15T10:00:00.000Z",
          pharmacyTenantId: null,
          resultingOrderId: null,
          doctorDecisionUserId: null,
          doctorDecisionAt: null,
          doctorRejectionReason: null,
          createdAt: "2026-05-14T00:00:00.000Z",
          updatedAt: "2026-05-14T00:00:00.000Z",
        },
        plan: {
          id: "plan-1",
          prescriptionId: "rx-1",
          prescriptionItemId: "item-1",
          patientId: "pat-1",
          cycleType: "monthly",
          cycleDays: null,
          totalAllowedRefills: 6,
          refillsUsed: 1,
          startDate: "2026-05-01",
          endDate: null,
          nextEligibleRefillDate: "2026-05-20",
          status: "active",
          requiresDoctorApprovalEachTime: true,
          notes: null,
          createdAt: "2026-05-01T00:00:00.000Z",
          updatedAt: "2026-05-01T00:00:00.000Z",
        },
        medicationName: "Metformin 500mg",
        schedulingHint: {
          nextRefillDueDate: "2026-05-18",
          estimatedRunOutDate: "2026-05-23",
          confidence: "medium",
          reasonCodes: [],
          manualReviewRequired: false,
          unitsPerDay: 2,
          daysSupply: 30,
          reminderBufferDays: 5,
          nextCycleEligibleDate: null,
        },
        reminderVisibility: {
          reminderDueSoon: true,
          manualReviewRequired: false,
          lastReminderSentAt: null,
          nextRefillDueDate: "2026-05-18",
          estimatedRunOutDate: "2026-05-23",
          schedulingConfidence: "medium",
        },
        urgency: "due_soon",
        flags: {
          manualReviewRequired: false,
          followUpRequested: true,
          persistedManualReview: false,
          lowConfidence: false,
          overdue: false,
          dueSoon: true,
          duplicateProtectionActive: true,
        },
      },
    ]);

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <DoctorRefillRequestsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("refill-review-queue")).toBeTruthy();
      expect(screen.getByText("Metformin 500mg")).toBeTruthy();
      expect(screen.getByText(/Medium confidence/i)).toBeTruthy();
      expect(screen.getByTestId("queue-review-status")).toBeTruthy();
      expect(screen.getByTestId("queue-review-note")).toHaveTextContent(
        "Call before approving",
      );
    });
  });
});
