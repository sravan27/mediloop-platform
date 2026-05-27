import type { CountryCode } from "../types/statuses.ts";

const SUPPORTED: readonly CountryCode[] = ["FR", "LU"];

/** Infer FR/LU from free-text address lines (visit address, postal labels). */
export function inferCountryCodeFromText(
  raw: string | null | undefined,
): CountryCode | null {
  const text = (raw ?? "").trim();
  if (!text) return null;

  const upper = text.toUpperCase();
  if (
    /\bLUXEMBOURG\b/.test(upper) ||
    /\bL-\d{4}\b/.test(upper) ||
    /,\s*LU\s*$/i.test(text)
  ) {
    return "LU";
  }
  if (
    /\bFRANCE\b/.test(upper) ||
    /,\s*FR\s*$/i.test(text) ||
    /\b\d{5}\s+[A-ZÀ-Ÿ-]+\s*$/i.test(text)
  ) {
    return "FR";
  }
  return null;
}

export function normalizeSupportedCountryCode(
  raw: string | null | undefined,
): CountryCode | null {
  const code = (raw ?? "").trim().toUpperCase();
  if (code === "FR" || code === "LU") return code;
  if (code === "LUXEMBOURG") return "LU";
  if (code === "FRANCE") return "FR";
  return inferCountryCodeFromText(raw);
}

export function jurisdictionFromCountryCode(
  countryCode: CountryCode,
): "FR" | "LU" | "EU_OTHER" {
  if (countryCode === "FR") return "FR";
  if (countryCode === "LU") return "LU";
  return "EU_OTHER";
}

export function isSupportedCountryCode(v: unknown): v is CountryCode {
  return typeof v === "string" &&
    (SUPPORTED as readonly string[]).includes(v);
}
