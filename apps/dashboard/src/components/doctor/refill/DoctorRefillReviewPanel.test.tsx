/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { RefillReviewContext } from "@/services/refillReviewApi";

const mockFollowUp = vi.fn();
const mockManual = vi.fn();

vi.mock("@/services/refillReviewApi", () => ({
  requestRefillFollowUp: (...args: unknown[]) => mockFollowUp(...args),
  flagRefillManualReview: (...args: unknown[]) => mockManual(...args),
}));

vi.mock("@/components/recurring/RefillRequestActions", () => ({
  RefillRequestActions: () => <div data-testid="refill-actions-stub" />,
}));

import { DoctorRefillReviewPanel } from "./DoctorRefillReviewPanel";

function buildReview(
  overrides: Partial<RefillReviewContext> & {
    request?: Partial<RefillReviewContext["request"]>;
    clinicalHolds?: Partial<RefillReviewContext["clinicalHolds"]>;
  } = {},
): RefillReviewContext {
  const base: RefillReviewContext = {
    request: {
      id: "req-1",
      recurringPlanId: "plan-1",
      prescriptionItemId: "item-1",
      patientId: "pat-1",
      triggeredBy: "patient",
      status: "pending_doctor_approval",
      reviewStatus: "follow_up_requested",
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
    prescription: {
      id: "rx-1",
      patientId: "pat-1",
      animalId: null,
      prescriberType: "doctor",
      signedAt: "2026-05-01T00:00:00.000Z",
      professionalTenantId: "tenant-1",
    },
    item: {
      id: "item-1",
      medicationName: "Metformin",
      medicationCode: "MET",
      prescribedQuantity: 30,
      unit: "tablet",
      structuredDosage: null,
      doseAmount: 1,
      doseUnit: "tablet",
      frequencyPerDay: 2,
      durationDays: 30,
      route: "oral",
      instructions: null,
      boxSize: 30,
    },
    schedulingHint: {
      nextRefillDueDate: null,
      estimatedRunOutDate: null,
      confidence: "high",
      reasonCodes: [],
      manualReviewRequired: false,
      unitsPerDay: 1,
      daysSupply: 30,
      reminderBufferDays: 5,
      nextCycleEligibleDate: null,
    },
    reminderVisibility: {
      reminderDueSoon: false,
      manualReviewRequired: false,
      lastReminderSentAt: null,
      nextRefillDueDate: null,
      estimatedRunOutDate: null,
      schedulingConfidence: "high",
    },
    urgency: "routine",
    flags: {
      manualReviewRequired: false,
      followUpRequested: true,
      persistedManualReview: false,
      lowConfidence: false,
      overdue: false,
      dueSoon: false,
      duplicateProtectionActive: true,
    },
    adherence: null,
    planRefillHistory: [],
    clinicalHolds: {
      followUpRequested: true,
      manualReviewFlagged: false,
      reviewStatus: "follow_up_requested",
      reviewNote: "Call patient",
      reviewedAt: "2026-05-15T10:00:00.000Z",
      reviewedByUserId: "doc-1",
      followUpRequestedAt: "2026-05-15T10:00:00.000Z",
      manualReviewRequiredAt: null,
    },
  };
  return {
    ...base,
    ...overrides,
    request: { ...base.request, ...overrides.request },
    clinicalHolds: { ...base.clinicalHolds, ...overrides.clinicalHolds },
    flags: { ...base.flags, ...overrides.flags },
  };
}

describe("DoctorRefillReviewPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFollowUp.mockResolvedValue({ followUpRequested: true });
    mockManual.mockResolvedValue({ manualReviewFlagged: true });
  });

  it("disables follow-up action when already requested", () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <DoctorRefillReviewPanel
            review={buildReview()}
            role="doctor"
            onMutated={() => {}}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const btn = screen.getByTestId("refill-request-follow-up");
    expect(btn).toBeDisabled();
    expect(btn.textContent).toMatch(/Follow-up recorded/i);
    expect(screen.getByTestId("badge-follow-up")).toBeTruthy();
    expect(screen.getByTestId("refill-review-note")).toHaveValue("Call patient");
  });

  it("disables manual review when already flagged", () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <DoctorRefillReviewPanel
            review={buildReview({
            request: { reviewStatus: "manual_review_required" },
            clinicalHolds: {
              followUpRequested: false,
              manualReviewFlagged: true,
              reviewStatus: "manual_review_required",
              reviewNote: null,
              reviewedAt: "2026-05-15T11:00:00.000Z",
              reviewedByUserId: "doc-1",
              followUpRequestedAt: null,
              manualReviewRequiredAt: "2026-05-15T11:00:00.000Z",
            },
            flags: {
              manualReviewRequired: true,
              followUpRequested: false,
              persistedManualReview: true,
              lowConfidence: false,
              overdue: false,
              dueSoon: false,
              duplicateProtectionActive: true,
            },
          })}
            role="doctor"
            onMutated={() => {}}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const btn = screen.getByTestId("refill-flag-manual-review");
    expect(btn).toBeDisabled();
    expect(btn.textContent).toMatch(/Manual review flagged/i);
  });
});
