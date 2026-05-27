/** Jurisdiction codes accepted by Phase 2 prescription drafting APIs. */
export const PRESCRIPTION_COUNTRY_CODES = ["FR", "LU"] as const;

export type PrescriptionCountryCode = (typeof PRESCRIPTION_COUNTRY_CODES)[number];

export const DEFAULT_PRESCRIPTION_COUNTRY_CODE: PrescriptionCountryCode = "LU";

/** Environment override (e.g. VITE_DEFAULT_PRESCRIPTION_COUNTRY=FR). */
export function getAppDefaultPrescriptionCountry(): PrescriptionCountryCode {
  const fromEnv = normalizePrescriptionCountryCode(
    import.meta.env.VITE_DEFAULT_PRESCRIPTION_COUNTRY as string | undefined,
  );
  return fromEnv ?? DEFAULT_PRESCRIPTION_COUNTRY_CODE;
}

export const PRESCRIPTION_COUNTRY_OPTIONS: Array<{
  value: PrescriptionCountryCode;
  label: string;
}> = [
  { value: "LU", label: "Luxembourg" },
  { value: "FR", label: "France" },
];

export function normalizePrescriptionCountryCode(
  raw: string | null | undefined,
): PrescriptionCountryCode | null {
  const code = (raw ?? "").trim().toUpperCase();
  if (!code) return null;
  return (PRESCRIPTION_COUNTRY_CODES as readonly string[]).includes(code)
    ? (code as PrescriptionCountryCode)
    : null;
}
