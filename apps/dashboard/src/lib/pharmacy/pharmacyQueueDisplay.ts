import type {
  ApiPharmacyInboxItem,
  ApiPreparationItemAvailability,
  PharmacyInboxStatus,
  PreparationAvailabilityTag,
} from "@/services/pharmacyApi";

export type PharmacyOrderKind = "refill" | "first_prescription";

export function pharmacyOrderKind(
  inbox: Pick<ApiPharmacyInboxItem, "refillRequestId">,
): PharmacyOrderKind {
  return inbox.refillRequestId ? "refill" : "first_prescription";
}

/** Patient-safe reference — no full clinical narrative, truncated id only. */
export function formatPharmacyPatientReference(
  patientId: string | null | undefined,
): string {
  if (!patientId) return "Patient reference unavailable";
  const tail = patientId.replace(/-/g, "").slice(-8).toUpperCase();
  return `Patient ····${tail}`;
}

export type PreparationStockMatchSource =
  | "medication_catalog"
  | "manual_stock"
  | "unavailable";

export function stockMatchSourceLabel(
  source: PreparationStockMatchSource,
): string {
  switch (source) {
    case "medication_catalog":
      return "Medication catalog";
    case "manual_stock":
      return "Manual stock item";
    default:
      return "Unavailable";
  }
}

export function hasStockAttentionTag(
  item: Pick<
    ApiPreparationItemAvailability,
    "primaryTag" | "tags" | "batchExpired"
  >,
): boolean {
  if (item.batchExpired) return true;
  const warn: PreparationAvailabilityTag[] = [
    "low_stock",
    "partially_available",
    "out_of_stock",
    "under_order",
    "discontinued_or_unavailable",
  ];
  return warn.some((t) => t === item.primaryTag || item.tags.includes(t));
}

export interface PharmacyNextAction {
  label: string;
  detail: string;
}

export function pharmacyInboxNextAction(
  status: PharmacyInboxStatus,
  isRefill: boolean,
): PharmacyNextAction {
  switch (status) {
    case "received":
      return {
        label: "Review and accept",
        detail: isRefill
          ? "Approved refill routed to your pharmacy — accept to begin fulfillment."
          : "New prescription routed to your pharmacy — accept or reject.",
      };
    case "accepted":
      return {
        label: "Start preparation",
        detail: "Open preparation to check stock and begin basket assembly.",
      };
    case "preparing":
      return {
        label: "Continue preparation",
        detail: "Complete basket assembly, then request patient payment when ready.",
      };
    case "ready":
      return {
        label: "Finalize handoff",
        detail: "Order is ready — complete dispensing in your workflow.",
      };
    default:
      return {
        label: "View details",
        detail: "No further action available for this status.",
      };
  }
}

export function pharmacyPreparationNextAction(input: {
  inboxStatus: PharmacyInboxStatus;
  overallStatus: "ready_to_assemble" | "needs_attention";
  hasOrder: boolean;
  orderLocked: boolean;
}): PharmacyNextAction {
  if (input.inboxStatus === "accepted") {
    return {
      label: "Start preparation",
      detail: "Claim this order and load the live stock availability snapshot.",
    };
  }
  if (input.orderLocked) {
    return {
      label: "Awaiting patient payment",
      detail: "Basket is locked — patient completes payment outside this screen.",
    };
  }
  if (!input.hasOrder) {
    if (input.overallStatus === "needs_attention") {
      return {
        label: "Resolve stock issues",
        detail: "Review shortages, substitutions, or unavailable lines before saving the basket.",
      };
    }
    return {
      label: "Assemble basket",
      detail: "All lines look dispensable — save patient choices in the basket form.",
    };
  }
  return {
    label: "Request payment",
    detail: "Basket saved — lock the order and issue the patient payment session.",
  };
}
