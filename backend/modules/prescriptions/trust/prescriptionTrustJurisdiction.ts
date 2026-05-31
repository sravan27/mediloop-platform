import type { CountryCode } from "../types/statuses.ts";
import {
  getConfiguredPrescriptionTrustProviderId,
  parsePrescriptionTrustProviderId,
  type PrescriptionTrustProviderId,
} from "./types/prescriptionTrustProvider.types.ts";

function parseJurisdictionProviderMap(): Map<CountryCode, PrescriptionTrustProviderId> {
  const raw = (Deno.env.get("PRESCRIPTION_TRUST_PROVIDER_JURISDICTIONS") ?? "")
    .trim();
  const map = new Map<CountryCode, PrescriptionTrustProviderId>();
  if (!raw) return map;

  for (const segment of raw.split(",")) {
    const [country, provider] = segment.split(":").map((part) => part.trim());
    if (!country || !provider) continue;
    const normalizedCountry = country.toUpperCase();
    if (normalizedCountry !== "FR" && normalizedCountry !== "LU") continue;
    map.set(
      normalizedCountry as CountryCode,
      parsePrescriptionTrustProviderId(provider),
    );
  }
  return map;
}

export function resolvePrescriptionTrustProviderId(input?: {
  explicit?: PrescriptionTrustProviderId | null;
  jurisdictionCountry?: CountryCode | null;
}): PrescriptionTrustProviderId {
  if (input?.explicit) return input.explicit;

  const jurisdictionMap = parseJurisdictionProviderMap();
  const country = input?.jurisdictionCountry ?? null;
  if (country && jurisdictionMap.has(country)) {
    return jurisdictionMap.get(country)!;
  }

  return getConfiguredPrescriptionTrustProviderId();
}

export function listConfiguredJurisdictionProviders(): Array<{
  countryCode: CountryCode;
  providerId: PrescriptionTrustProviderId;
}> {
  return [...parseJurisdictionProviderMap()].map(([countryCode, providerId]) => ({
    countryCode,
    providerId,
  }));
}
