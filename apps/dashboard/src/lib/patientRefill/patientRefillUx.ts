/**
 * Patient-facing refill reminder UX state + copy (dashboard only).
 */

import type { ApiRecurringPlan } from "@/services/prescriptionsApi";
import type { ApiRecurringPlanReminderVisibility } from "@/services/prescriptionsApi";
import type {
  ApiRefillRequest,
  RefillRequestReviewStatus,
} from "@/services/recurringApi";

export type PatientRefillUxState =
  | "plan_completed"
  | "pending"
  | "due_soon"
  | "manual_review_due"
  | "manual_review_not_due"
  | "not_due_yet";

export interface PatientRefillUxModel {
  state: PatientRefillUxState;
  title: string;
  description: string;
  showRequestCta: boolean;
}

function openRefillRequest(
  refills: ApiRefillRequest[] | undefined,
): ApiRefillRequest | null {
  if (!refills?.length) return null;
  return (
    refills.find((r) =>
      r.status === "pending_doctor_approval" ||
      r.status === "approved" ||
      r.status === "sent_to_pharmacy"
    ) ?? null
  );
}

export function derivePatientRefillUx(
  plan: ApiRecurringPlan,
  visibility: ApiRecurringPlanReminderVisibility | undefined,
  refills: ApiRefillRequest[] | undefined,
): PatientRefillUxModel {
  const v = visibility;
  const pending = openRefillRequest(refills);
  const exhausted = plan.refillsUsed >= plan.totalAllowedRefills;
  const inactive = plan.status !== "active";

  if (inactive || exhausted) {
    return {
      state: "plan_completed",
      title: "Plan completed",
      description: exhausted
        ? "You have used all refills on this recurring plan. Contact your prescriber if you need a new prescription."
        : "This recurring plan is no longer active. Contact your prescriber if you need help.",
      showRequestCta: false,
    };
  }

  if (pending) {
    const reviewCopy = patientReviewStatusCopy(pending.reviewStatus);
    return {
      state: "pending",
      title: reviewCopy.title,
      description: reviewCopy.description,
      showRequestCta: false,
    };
  }

  const dueSoon = v?.reminderDueSoon === true;
  const manualReview = v?.manualReviewRequired === true;

  if (dueSoon && manualReview) {
    return {
      state: "manual_review_due",
      title: "Refill due soon",
      description:
        "Your supply may run low soon. Because your dosing schedule needs manual review, your prescriber will check your request carefully. Submitting a request does not skip approval.",
      showRequestCta: true,
    };
  }

  if (dueSoon) {
    return {
      state: "due_soon",
      title: "Refill due soon",
      description:
        "Based on your prescription schedule, you may need a refill soon. You can request one now; your prescriber will review it before anything is sent to a pharmacy.",
      showRequestCta: true,
    };
  }

  if (manualReview) {
    return {
      state: "manual_review_not_due",
      title: "Manual review recommended",
      description:
        "We could not estimate your refill timing automatically. When you are running low, you can request a refill or contact your prescriber or pharmacy.",
      showRequestCta: false,
    };
  }

  return {
    state: "not_due_yet",
    title: "No refill needed yet",
    description:
      "Based on your current schedule, a refill is not due yet. You can return here when your supply runs lower.",
    showRequestCta: false,
  };
}

function patientReviewStatusCopy(reviewStatus: RefillRequestReviewStatus): {
  title: string;
  description: string;
} {
  switch (reviewStatus) {
    case "follow_up_requested":
      return {
        title: "Doctor requested follow-up",
        description:
          "Your prescriber asked to follow up with you before deciding on this refill. They may contact you through your usual care channels.",
      };
    case "manual_review_required":
      return {
        title: "Manual review required",
        description:
          "Your refill needs extra prescriber review. You will be notified when there is an update.",
      };
    default:
      return {
        title: "Doctor approval pending",
        description:
          "Your refill request was submitted and is waiting for your prescriber to review. You will be notified when there is an update.",
      };
  }
}

export function reminderVisibilityToSchedulingHint(
  visibility: ApiRecurringPlanReminderVisibility | undefined,
): import("@/lib/prescriptions/refillSchedulingDisplay").ApiRefillSchedulingHint | null {
  if (!visibility) return null;
  const confidence = (visibility.schedulingConfidence ??
    "manual_review") as import("@/lib/prescriptions/refillSchedulingDisplay").SchedulingConfidence;
  return {
    nextRefillDueDate: visibility.nextRefillDueDate,
    estimatedRunOutDate: visibility.estimatedRunOutDate,
    confidence,
    reasonCodes: [],
    manualReviewRequired: visibility.manualReviewRequired,
    unitsPerDay: null,
    daysSupply: null,
    reminderBufferDays: 5,
    nextCycleEligibleDate: null,
  };
}
