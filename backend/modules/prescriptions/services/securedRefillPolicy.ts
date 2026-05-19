/**
 * Secured recurring refill policy — gated by MEDILOOP_SECURED_REFILL_ON_APPROVE.
 */

import type { RecurringPrescriptionPlan } from "../types/recurring.ts";
import type { SecuredRefillMode } from "../types/statuses.ts";

export type SecuredRefillMintDecision =
  | { action: "skip" }
  | { action: "mint"; required: boolean };

export function isSecuredRefillOnApproveEnabled(): boolean {
  const raw = (Deno.env.get("MEDILOOP_SECURED_REFILL_ON_APPROVE") ?? "")
    .trim()
    .toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

/**
 * Whether approval should attempt to mint a new secured artifact for this refill.
 *
 * - Flag off or plan `off` → legacy refill flow only.
 * - `inherit` → mint only when a non-revoked canonical secured artifact already exists.
 * - `required` → must mint; approval fails if mint cannot complete.
 */
export function resolveSecuredRefillMintDecision(
  plan: Pick<RecurringPrescriptionPlan, "securedRefillMode">,
  hasSourceSecuredArtifact: boolean,
): SecuredRefillMintDecision {
  if (!isSecuredRefillOnApproveEnabled()) {
    return { action: "skip" };
  }
  const mode = plan.securedRefillMode ?? "inherit";
  if (mode === "off") {
    return { action: "skip" };
  }
  if (mode === "inherit") {
    if (!hasSourceSecuredArtifact) {
      return { action: "skip" };
    }
    return { action: "mint", required: false };
  }
  // required
  return { action: "mint", required: true };
}

export function normalizeSecuredRefillMode(
  value: unknown,
): SecuredRefillMode {
  if (value === "required" || value === "off" || value === "inherit") {
    return value;
  }
  return "inherit";
}
