import { recordAuditEvent } from "../../auth/services/auditEventService.ts";
import type { StripeConnectOnboardingStatus } from "../types/stripeConnect.ts";

export type StripeConnectAuditPurpose =
  | "stripe_connect.onboarding_started"
  | "stripe_connect.status_synced"
  | "stripe_connect.action_required"
  | "stripe_connect.ready_for_payouts"
  | "stripe_connect.suspended";

function purposeForStatus(
  status: StripeConnectOnboardingStatus,
  previousStatus?: StripeConnectOnboardingStatus | null,
): StripeConnectAuditPurpose {
  if (status === "action_required") return "stripe_connect.action_required";
  if (status === "ready_for_payouts") return "stripe_connect.ready_for_payouts";
  if (status === "suspended") return "stripe_connect.suspended";
  if (
    previousStatus === "not_started" &&
    status === "pending_verification"
  ) {
    return "stripe_connect.onboarding_started";
  }
  return "stripe_connect.status_synced";
}

export async function auditStripeConnectLifecycle(input: {
  actorUserId: string;
  tenantId: string;
  stripeConnectAccountId?: string | null;
  previousStatus?: StripeConnectOnboardingStatus | null;
  newStatus: StripeConnectOnboardingStatus;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const purpose = purposeForStatus(input.newStatus, input.previousStatus);
  await recordAuditEvent({
    userId: input.actorUserId,
    tenantId: input.tenantId,
    action: purpose,
    resourceType: "StripeConnectAccount",
    resourceId: input.stripeConnectAccountId ?? input.tenantId,
    outcome: "success",
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    metadata: {
      event_type: purpose,
      previous_status: input.previousStatus ?? null,
      new_status: input.newStatus,
      stripe_connect_account_id: input.stripeConnectAccountId ?? null,
      ...input.metadata,
    },
  });
}
