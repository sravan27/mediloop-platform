export type StripeConnectOnboardingStatus =
  | "not_started"
  | "pending_verification"
  | "action_required"
  | "ready_for_payouts"
  | "suspended";

export type StripeConnectAccountType = "express" | "standard" | "custom";

export type StripeConnectAccountRow = {
  tenant_id: string;
  jurisdiction: string;
  connect_account_type: StripeConnectAccountType;
  stripe_connect_account_id: string | null;
  onboarding_status: StripeConnectOnboardingStatus;
  charges_enabled: boolean;
  payouts_enabled: boolean;
  requirements_currently_due: unknown;
  last_connect_sync_at: string | null;
  created_at: string;
  updated_at: string;
};

export type StripeConnectAccountDto = {
  tenantId: string;
  jurisdiction: string;
  connectAccountType: StripeConnectAccountType;
  stripeConnectAccountId: string | null;
  onboardingStatus: StripeConnectOnboardingStatus;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  requirementsCurrentlyDue: string[];
  lastConnectSyncAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type StripeConnectStatusResponse = {
  account: StripeConnectAccountDto;
  statusLabel: string;
  connectEnabled: boolean;
};

export type StripeConnectOnboardingLinkResponse = {
  url: string;
  expiresAt: number;
  account: StripeConnectAccountDto;
};

export function rowToStripeConnectDto(
  row: StripeConnectAccountRow,
): StripeConnectAccountDto {
  const requirements = Array.isArray(row.requirements_currently_due)
    ? row.requirements_currently_due.map(String)
    : [];

  return {
    tenantId: row.tenant_id,
    jurisdiction: row.jurisdiction,
    connectAccountType: row.connect_account_type,
    stripeConnectAccountId: row.stripe_connect_account_id,
    onboardingStatus: row.onboarding_status,
    chargesEnabled: row.charges_enabled,
    payoutsEnabled: row.payouts_enabled,
    requirementsCurrentlyDue: requirements,
    lastConnectSyncAt: row.last_connect_sync_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function statusLabelFor(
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

/** API-safe payload — never includes bank/IBAN fields. */
export function toPublicConnectDto(
  dto: StripeConnectAccountDto,
): StripeConnectAccountDto {
  return { ...dto };
}
