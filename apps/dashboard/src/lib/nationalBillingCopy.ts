/**
 * PR 9 — Centralized national billing / reimbursement copy.
 * Do not use forbidden phrases unless the matching verification flag is true.
 */

export type NationalLinkStatus =
  | "not_linked"
  | "pending_verification"
  | "linked"
  | "suspended";

export type OfficialSubmissionStatus =
  | "not_applicable"
  | "pending"
  | "submitted"
  | "accepted"
  | "rejected"
  | "unavailable";

export type ReimbursementOrderContext = {
  reimbursementEnabled: boolean;
  nationalLinkStatus: NationalLinkStatus;
  hasClaimReference: boolean;
};

const FORBIDDEN_UNVERIFIED = [
  "Connected to CNS",
  "Official CNS prescription",
  "Tiers payant active",
  "CNS approved",
  "Automatically reimbursed",
] as const;

export function getForbiddenNationalBillingPhrases(): readonly string[] {
  return FORBIDDEN_UNVERIFIED;
}

export function getNationalBillingLabel(status: NationalLinkStatus): string {
  switch (status) {
    case "linked":
      return "CNS profile linked";
    case "pending_verification":
      return "CNS linking pending";
    case "suspended":
      return "CNS profile suspended";
    case "not_linked":
    default:
      return "Not linked";
  }
}

export function getReimbursementAvailabilityLabel(
  ctx: ReimbursementOrderContext,
): string {
  if (!ctx.reimbursementEnabled) {
    return "CNS reimbursement not yet enabled — patient pays full amount today";
  }
  if (ctx.nationalLinkStatus !== "linked") {
    return "CNS reimbursement unavailable for this order";
  }
  if (ctx.hasClaimReference) {
    return "CNS claim pending";
  }
  return "Reimbursement estimate (informational)";
}

export function getOfficialPrescriptionLabel(
  status: OfficialSubmissionStatus,
): string {
  switch (status) {
    case "accepted":
      return "National prescription reference recorded";
    case "submitted":
    case "pending":
      return "National submission pending";
    case "rejected":
      return "National submission not accepted";
    case "unavailable":
      return "National e-prescription not available";
    case "not_applicable":
    default:
      return "Mediloop prescription (not a national e-prescription)";
  }
}

/** Informational rate from catalog — not a live CNS guarantee. */
export function getInformationalReimbursementRateLabel(ratePercent: number | null): string {
  if (ratePercent == null || !Number.isFinite(ratePercent)) {
    return "Informational reimbursement rate unavailable";
  }
  return `Informational reimbursement rate: ${ratePercent}%`;
}
