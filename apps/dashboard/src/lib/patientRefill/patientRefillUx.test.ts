import { describe, expect, it } from "vitest";
import { derivePatientRefillUx } from "@/lib/patientRefill/patientRefillUx";
import type { ApiRecurringPlan } from "@/services/prescriptionsApi";

function basePlan(
  overrides: Partial<ApiRecurringPlan> = {},
): ApiRecurringPlan {
  return {
    id: "plan-1",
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
    ...overrides,
  };
}

describe("derivePatientRefillUx", () => {
  it("shows CTA when refill due soon", () => {
    const ux = derivePatientRefillUx(
      basePlan(),
      {
        reminderDueSoon: true,
        manualReviewRequired: false,
        lastReminderSentAt: null,
        nextRefillDueDate: "2026-05-20",
        estimatedRunOutDate: "2026-05-25",
        schedulingConfidence: "high",
      },
      [],
    );
    expect(ux.state).toBe("due_soon");
    expect(ux.showRequestCta).toBe(true);
  });

  it("shows pending without CTA when open request exists", () => {
    const ux = derivePatientRefillUx(
      basePlan(),
      { reminderDueSoon: true, manualReviewRequired: false, lastReminderSentAt: null, nextRefillDueDate: null, estimatedRunOutDate: null, schedulingConfidence: "high" },
      [{
        id: "req-1",
        recurringPlanId: "plan-1",
        prescriptionItemId: "item-1",
        patientId: "patient-1",
        triggeredBy: "patient",
        status: "pending_doctor_approval",
        reviewStatus: "pending_review",
        pharmacyTenantId: null,
        resultingOrderId: null,
        doctorDecisionUserId: null,
        doctorDecisionAt: null,
        doctorRejectionReason: null,
        createdAt: "2026-05-10T00:00:00.000Z",
        updatedAt: "2026-05-10T00:00:00.000Z",
      }],
    );
    expect(ux.state).toBe("pending");
    expect(ux.showRequestCta).toBe(false);
    expect(ux.title).toMatch(/Doctor approval pending/i);
  });

  it("shows follow-up copy when doctor requested follow-up", () => {
    const ux = derivePatientRefillUx(
      basePlan(),
      { reminderDueSoon: true, manualReviewRequired: false, lastReminderSentAt: null, nextRefillDueDate: null, estimatedRunOutDate: null, schedulingConfidence: "high" },
      [{
        id: "req-1",
        recurringPlanId: "plan-1",
        prescriptionItemId: "item-1",
        patientId: "patient-1",
        triggeredBy: "patient",
        status: "pending_doctor_approval",
        reviewStatus: "follow_up_requested",
        pharmacyTenantId: null,
        resultingOrderId: null,
        doctorDecisionUserId: null,
        doctorDecisionAt: null,
        doctorRejectionReason: null,
        createdAt: "2026-05-10T00:00:00.000Z",
        updatedAt: "2026-05-10T00:00:00.000Z",
      }],
    );
    expect(ux.title).toMatch(/follow-up/i);
    expect(ux.description).not.toMatch(/Internal/i);
  });

  it("shows manual review required copy from persisted review status", () => {
    const ux = derivePatientRefillUx(
      basePlan(),
      { reminderDueSoon: false, manualReviewRequired: false, lastReminderSentAt: null, nextRefillDueDate: null, estimatedRunOutDate: null, schedulingConfidence: "high" },
      [{
        id: "req-1",
        recurringPlanId: "plan-1",
        prescriptionItemId: "item-1",
        patientId: "patient-1",
        triggeredBy: "patient",
        status: "pending_doctor_approval",
        reviewStatus: "manual_review_required",
        pharmacyTenantId: null,
        resultingOrderId: null,
        doctorDecisionUserId: null,
        doctorDecisionAt: null,
        doctorRejectionReason: null,
        createdAt: "2026-05-10T00:00:00.000Z",
        updatedAt: "2026-05-10T00:00:00.000Z",
      }],
    );
    expect(ux.title).toMatch(/Manual review required/i);
  });

  it("shows manual review copy without CTA when not due", () => {
    const ux = derivePatientRefillUx(
      basePlan(),
      {
        reminderDueSoon: false,
        manualReviewRequired: true,
        lastReminderSentAt: null,
        nextRefillDueDate: null,
        estimatedRunOutDate: null,
        schedulingConfidence: "manual_review",
      },
      [],
    );
    expect(ux.state).toBe("manual_review_not_due");
    expect(ux.showRequestCta).toBe(false);
  });

  it("shows plan completed when refills exhausted", () => {
    const ux = derivePatientRefillUx(
      basePlan({ refillsUsed: 6, totalAllowedRefills: 6 }),
      undefined,
      [],
    );
    expect(ux.state).toBe("plan_completed");
    expect(ux.showRequestCta).toBe(false);
  });
});
