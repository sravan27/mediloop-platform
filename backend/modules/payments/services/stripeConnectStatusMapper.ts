import type { StripeConnectOnboardingStatus } from "../types/stripeConnect.ts";

export type StripeAccountSnapshot = {
  id: string;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  disabledReason: string | null;
  requirementsCurrentlyDue: string[];
  requirementsPastDue: string[];
};

export function mapStripeAccountToOnboardingStatus(
  account: StripeAccountSnapshot,
  previous: StripeConnectOnboardingStatus = "not_started",
): StripeConnectOnboardingStatus {
  if (account.disabledReason) {
    return "suspended";
  }

  const hasDue = account.requirementsCurrentlyDue.length > 0 ||
    account.requirementsPastDue.length > 0;

  if (account.chargesEnabled && account.payoutsEnabled && !hasDue) {
    return "ready_for_payouts";
  }

  if (hasDue) {
    return "action_required";
  }

  if (account.id) {
    return "pending_verification";
  }

  return previous === "not_started" ? "not_started" : "pending_verification";
}

export function snapshotFromStripeAccount(
  account: Record<string, unknown>,
): StripeAccountSnapshot {
  const requirements = account.requirements as
    | Record<string, unknown>
    | undefined;

  const currentlyDue = Array.isArray(requirements?.currently_due)
    ? requirements!.currently_due.map(String)
    : [];
  const pastDue = Array.isArray(requirements?.past_due)
    ? requirements!.past_due.map(String)
    : [];

  return {
    id: String(account.id ?? ""),
    chargesEnabled: Boolean(account.charges_enabled),
    payoutsEnabled: Boolean(account.payouts_enabled),
    disabledReason: requirements?.disabled_reason == null
      ? null
      : String(requirements.disabled_reason),
    requirementsCurrentlyDue: currentlyDue,
    requirementsPastDue: pastDue,
  };
}
