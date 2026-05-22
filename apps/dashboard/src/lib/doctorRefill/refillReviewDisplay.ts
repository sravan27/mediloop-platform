import type { RefillReviewUrgency } from "@/services/refillReviewApi";
import type {
  RefillRequestReviewStatus,
  RefillTriggeredBy,
} from "@/services/recurringApi";

export function urgencyLabel(urgency: RefillReviewUrgency): string {
  switch (urgency) {
    case "overdue":
      return "Overdue";
    case "due_soon":
      return "Due soon";
    default:
      return "Routine";
  }
}

export function urgencyBadgeClass(urgency: RefillReviewUrgency): string {
  switch (urgency) {
    case "overdue":
      return "bg-red-100 text-red-800";
    case "due_soon":
      return "bg-amber-100 text-amber-800";
    default:
      return "bg-slate-100 text-slate-700";
  }
}

export function reviewStatusLabel(
  status: RefillRequestReviewStatus,
): string {
  switch (status) {
    case "follow_up_requested":
      return "Follow-up requested";
    case "manual_review_required":
      return "Manual review required";
    case "pending_review":
      return "Pending review";
    case "approved":
      return "Approved";
    case "rejected":
      return "Rejected";
    default:
      return status;
  }
}

export function triggeredByLabel(triggeredBy: RefillTriggeredBy): string {
  switch (triggeredBy) {
    case "patient":
      return "Patient request";
    case "system":
      return "Reminder / system";
    case "pharmacist":
      return "Pharmacist";
    default:
      return triggeredBy;
  }
}
