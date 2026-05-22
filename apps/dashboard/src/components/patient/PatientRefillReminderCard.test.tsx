/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { PatientRefillReminderCard } from "@/components/patient/PatientRefillReminderCard";
import type { ApiRecurringPlan } from "@/services/prescriptionsApi";

const mockCreate = vi.fn();
vi.mock("@/services/recurringApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/recurringApi")>(
    "@/services/recurringApi",
  );
  return {
    ...actual,
    createPatientRefillRequest: (...args: unknown[]) => mockCreate(...args),
  };
});

const plan: ApiRecurringPlan = {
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
};

function renderCard(
  overrides: Partial<React.ComponentProps<typeof PatientRefillReminderCard>> = {},
) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <PatientRefillReminderCard
        plan={plan}
        reminderVisibility={{
          reminderDueSoon: true,
          manualReviewRequired: false,
          lastReminderSentAt: "2026-05-18T10:00:00.000Z",
          nextRefillDueDate: "2026-05-20",
          estimatedRunOutDate: "2026-05-25",
          schedulingConfidence: "high",
        }}
        refills={[]}
        {...overrides}
      />
    </QueryClientProvider>,
  );
}

describe("PatientRefillReminderCard", () => {
  beforeEach(() => {
    mockCreate.mockReset();
    mockCreate.mockResolvedValue({
      id: "req-new",
      recurringPlanId: plan.id,
      status: "pending_doctor_approval",
    });
  });

  it("renders reminder status and scheduling hint", () => {
    renderCard();
    expect(screen.getByTestId("patient-refill-reminder")).toBeTruthy();
    expect(screen.getByTestId("patient-refill-ux-state")).toHaveAttribute(
      "data-state",
      "due_soon",
    );
    expect(screen.getByTestId("refill-scheduling-hint")).toBeTruthy();
    expect(screen.getByTestId("scheduling-confidence-badge").textContent).toContain(
      "High confidence",
    );
  });

  it("shows request refill CTA and submits", async () => {
    const user = userEvent.setup();
    const onRequested = vi.fn();
    renderCard({ onRequested });
    const btn = screen.getByTestId("request-refill-cta");
    expect(btn).toBeTruthy();
    await user.click(btn);
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledWith("plan-abc");
      expect(onRequested).toHaveBeenCalled();
    });
  });

  it("hides CTA when not due", () => {
    renderCard({
      reminderVisibility: {
        reminderDueSoon: false,
        manualReviewRequired: false,
        lastReminderSentAt: null,
        nextRefillDueDate: "2026-08-01",
        estimatedRunOutDate: "2026-08-10",
        schedulingConfidence: "high",
      },
    });
    expect(screen.getByTestId("patient-refill-ux-state")).toHaveAttribute(
      "data-state",
      "not_due_yet",
    );
    expect(screen.queryByTestId("request-refill-cta")).toBeNull();
  });

  it("shows pending state without CTA", () => {
    renderCard({
      refills: [{
        id: "req-1",
        recurringPlanId: plan.id,
        prescriptionItemId: plan.prescriptionItemId,
        patientId: plan.patientId,
        triggeredBy: "patient",
        status: "pending_doctor_approval",
        pharmacyTenantId: null,
        resultingOrderId: null,
        doctorDecisionUserId: null,
        doctorDecisionAt: null,
        doctorRejectionReason: null,
        createdAt: "2026-05-10T00:00:00.000Z",
        updatedAt: "2026-05-10T00:00:00.000Z",
      }],
    });
    expect(screen.getByTestId("patient-refill-ux-state")).toHaveAttribute(
      "data-state",
      "pending",
    );
    expect(screen.getByTestId("doctor-approval-required")).toBeTruthy();
    expect(screen.queryByTestId("request-refill-cta")).toBeNull();
  });
});
