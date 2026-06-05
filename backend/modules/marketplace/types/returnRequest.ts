export const RETURN_POLICIES = [
  "returnable",
  "non_returnable",
  "damaged_only",
  "seller_approval_required",
  "platform_approval_required",
] as const;

export type ReturnPolicy = typeof RETURN_POLICIES[number];

export const RETURN_REQUEST_STATUSES = [
  "requested",
  "approved",
  "rejected",
  "received",
  "refund_pending",
  "refund_completed",
  "cancelled",
] as const;

export type ReturnRequestStatus = typeof RETURN_REQUEST_STATUSES[number];

export const REFUND_STATUSES = [
  "not_applicable",
  "pending",
  "approved",
  "completed",
  "failed",
] as const;

export type RefundStatus = typeof REFUND_STATUSES[number];

/** Buyer-initiated transitions. */
export const BUYER_RETURN_TRANSITIONS: Partial<
  Record<ReturnRequestStatus, readonly ReturnRequestStatus[]>
> = {
  requested: ["cancelled"],
};

/** Seller-initiated transitions. */
export const SELLER_RETURN_TRANSITIONS: Partial<
  Record<ReturnRequestStatus, readonly ReturnRequestStatus[]>
> = {
  requested: ["approved", "rejected"],
  approved: ["received"],
  received: ["refund_pending"],
};

export type ReturnRequestItemInput = {
  orderItemId: string;
  quantity: number;
  reason: string;
  conditionReported?: string | null;
};

export type ReturnRequestItemResponse = {
  id: string;
  orderItemId: string;
  quantity: number;
  reason: string;
  conditionReported: string | null;
  displayName: string;
};

export type ReturnRequestResponse = {
  id: string;
  orderId: string;
  sellerTenantId: string;
  status: ReturnRequestStatus;
  reason: string;
  customerMessage: string | null;
  sellerMessage: string | null;
  refundStatus: RefundStatus;
  requestedAt: string;
  approvedAt: string | null;
  rejectedAt: string | null;
  receivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  orderReference: string;
  items: ReturnRequestItemResponse[];
};

/** Policies that allow a return request to be opened. */
export function isReturnPolicyEligible(policy: ReturnPolicy): boolean {
  return policy !== "non_returnable";
}

export function parseReturnPolicy(raw: unknown): ReturnPolicy {
  const value = String(raw ?? "").trim();
  if ((RETURN_POLICIES as readonly string[]).includes(value)) {
    return value as ReturnPolicy;
  }
  return "seller_approval_required";
}

export function resolveReturnPolicyFromItemMetadata(
  metadata: Record<string, unknown>,
): ReturnPolicy {
  const explicit = metadata.returnPolicy ?? metadata.return_policy;
  if (explicit != null) return parseReturnPolicy(explicit);

  const regulatory = String(
    metadata.regulatoryType ?? metadata.regulatory_type ?? "",
  ).toLowerCase();
  if (
    regulatory.includes("prescription") ||
    metadata.isPrescription === true ||
    metadata.prescriptionRequired === true
  ) {
    return "non_returnable";
  }

  return "seller_approval_required";
}

export function buyerReturnStatusLabel(status: ReturnRequestStatus): string {
  switch (status) {
    case "requested":
      return "Return requested";
    case "approved":
      return "Return approved";
    case "rejected":
      return "Return rejected";
    case "received":
      return "Return received";
    case "refund_pending":
      return "Refund pending";
    case "refund_completed":
      return "Refund completed";
    case "cancelled":
      return "Return cancelled";
    default:
      return "Return in progress";
  }
}
