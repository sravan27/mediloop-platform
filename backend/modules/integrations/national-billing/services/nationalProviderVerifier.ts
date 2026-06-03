/**
 * National provider verification — CNS API not wired yet (PR 3).
 * Live verification must not set `linked` until registry/API confirms status.
 */

export type NationalVerifierInput = {
  jurisdiction: "LU" | "FR";
  nationalProviderId: string;
  nationalEstablishmentId: string | null;
};

export type NationalVerifierOutcome =
  | { result: "pending"; reason: string }
  | { result: "verified"; verificationSource: string }
  | { result: "failed"; reason: string };

export interface NationalProviderVerifier {
  verify(input: NationalVerifierInput): Promise<NationalVerifierOutcome>;
}

/** Default until CNS registry API is integrated — always pending. */
export class DisabledLuxembourgNationalVerifier implements NationalProviderVerifier {
  async verify(_input: NationalVerifierInput): Promise<NationalVerifierOutcome> {
    return {
      result: "pending",
      reason: "cns_api_not_configured",
    };
  }
}

/**
 * Sandbox-only: superadmin manual verify endpoint sets `linked` directly when
 * NATIONAL_BILLING_MANUAL_VERIFY_ALLOWED=1 in non-production (never in prod).
 * Optional auto-pending check timestamp only — never auto-links.
 */
export const nationalProviderVerifier: NationalProviderVerifier =
  new DisabledLuxembourgNationalVerifier();
