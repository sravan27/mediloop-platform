import type { StripeConnectOnboardingStatus } from "@/services/stripeConnectApi";

export function getPayoutSetupLabel(
  status: StripeConnectOnboardingStatus,
): string {
  switch (status) {
    case "not_started":
      return "Not started";
    case "pending_verification":
      return "Pending verification";
    case "action_required":
      return "Action required";
    case "ready_for_payouts":
      return "Ready for payouts";
    case "suspended":
      return "Suspended";
  }
}

export function payoutPrimaryActionLabel(
  status: StripeConnectOnboardingStatus,
): string {
  if (status === "not_started") return "Start payout setup";
  if (status === "ready_for_payouts") return "Refresh status";
  return "Continue setup";
}
