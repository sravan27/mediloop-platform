/**
 * PR 3 hardening — separate sandbox/manual verification from production CNS/eSanté registry checks.
 * @see docs/architecture/pr-3-national-billing-verification.md
 */

export const NATIONAL_VERIFICATION_SOURCE = {
  CNS_REGISTRY_API: "cns_registry_api",
  ESANTE_REGISTRY_API: "esante_registry_api",
  APPROVED_OFFICIAL_CHANNEL: "approved_official_channel",
  MANUAL_ADMIN: "manual_admin",
  FIXTURE: "fixture",
  DISABLED_ADAPTER: "disabled_adapter",
} as const;

export type NationalVerificationSource =
  typeof NATIONAL_VERIFICATION_SOURCE[keyof typeof NATIONAL_VERIFICATION_SOURCE];

const PRODUCTION_LINKED_SOURCES: ReadonlySet<string> = new Set([
  NATIONAL_VERIFICATION_SOURCE.CNS_REGISTRY_API,
  NATIONAL_VERIFICATION_SOURCE.ESANTE_REGISTRY_API,
  NATIONAL_VERIFICATION_SOURCE.APPROVED_OFFICIAL_CHANNEL,
]);

const NON_PRODUCTION_ONLY_SOURCES: ReadonlySet<string> = new Set([
  NATIONAL_VERIFICATION_SOURCE.MANUAL_ADMIN,
  NATIONAL_VERIFICATION_SOURCE.FIXTURE,
  NATIONAL_VERIFICATION_SOURCE.DISABLED_ADAPTER,
]);

export class NationalBillingVerificationGuardError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "NationalBillingVerificationGuardError";
  }
}

function envTruthy(name: string): boolean {
  const v = (Deno.env.get(name) ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

export function isProductionEnvironment(): boolean {
  const nodeEnv = (Deno.env.get("NODE_ENV") ?? "development").toLowerCase();
  return nodeEnv === "production" || nodeEnv === "prod";
}

export function isNationalVerificationSource(
  value: string | null | undefined,
): value is NationalVerificationSource {
  if (!value) return false;
  return Object.values(NATIONAL_VERIFICATION_SOURCE).includes(
    value as NationalVerificationSource,
  );
}

export function isProductionLinkedVerificationSource(
  source: string | null | undefined,
): boolean {
  return !!source && PRODUCTION_LINKED_SOURCES.has(source);
}

export function isNonProductionOnlyVerificationSource(
  source: string | null | undefined,
): boolean {
  return !!source && NON_PRODUCTION_ONLY_SOURCES.has(source);
}

/**
 * Manual superadmin verify is never allowed in production.
 * In non-production, requires NATIONAL_BILLING_MANUAL_VERIFY_ALLOWED=1.
 */
export function isManualAdminVerifyAllowed(): boolean {
  if (isProductionEnvironment()) {
    return false;
  }
  return envTruthy("NATIONAL_BILLING_MANUAL_VERIFY_ALLOWED");
}

export function manualAdminVerifyBlockReason(): string {
  if (isProductionEnvironment()) {
    return "manual_admin_verify_blocked_in_production";
  }
  if (!envTruthy("NATIONAL_BILLING_MANUAL_VERIFY_ALLOWED")) {
    return "manual_admin_verify_flag_not_set";
  }
  return "manual_admin_verify_allowed";
}

/**
 * Throws if `linked` would be persisted with a non-production verification source in production.
 */
export function assertProductionLinkedVerificationSource(
  verificationSource: string | null | undefined,
): void {
  if (!isProductionEnvironment()) {
    return;
  }
  if (!verificationSource) {
    throw new NationalBillingVerificationGuardError(
      "production_linked_source_required",
      "Production linked status requires verification_source from an official CNS/eSanté registry or approved channel.",
    );
  }
  if (!isProductionLinkedVerificationSource(verificationSource)) {
    throw new NationalBillingVerificationGuardError(
      "production_linked_source_forbidden",
      `Production cannot set national_link_status=linked with verification_source=${verificationSource}. ` +
        "Use cns_registry_api, esante_registry_api, or approved_official_channel.",
    );
  }
}

export function assertManualAdminVerifyAllowed(): void {
  if (!isManualAdminVerifyAllowed()) {
    throw new NationalBillingVerificationGuardError(
      "manual_verify_forbidden",
      isProductionEnvironment()
        ? "Manual national billing verification is not available in production. " +
          "Linked status must come from official CNS/eSanté registry verification."
        : "Manual national billing verification requires NATIONAL_BILLING_MANUAL_VERIFY_ALLOWED=1 in non-production environments.",
    );
  }
}
