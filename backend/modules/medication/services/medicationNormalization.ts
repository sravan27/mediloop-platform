/**
 * Pure normalization helpers for medication matching and display.
 */

const DOSAGE_FORM_ALIASES: Record<string, string> = {
  comprime: "tablet",
  comprimé: "tablet",
  "film-coated tablet": "tablet",
  gélule: "capsule",
  gelule: "capsule",
  capsule: "capsule",
  cp: "tablet",
};

export function normalizeMedicationName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9+./\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Accent-insensitive fold for pharmacy catalog search (ASCII-oriented pattern). */
export function foldAccentsForSearch(text: string): string {
  return normalizeMedicationName(text);
}

export function normalizeStrength(strength: string | null | undefined): string | null {
  if (!strength) return null;
  return strength
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/,/g, ".")
    .replace(/(\d)(mg|g|ml|µg|mcg)/i, "$1 $2")
    .trim();
}

export function normalizeDosageForm(form: string | null | undefined): string | null {
  if (!form) return null;
  const key = normalizeMedicationName(form);
  return DOSAGE_FORM_ALIASES[key] ?? key;
}

export function buildNormalizedDisplayName(parts: {
  brandName?: string | null;
  genericName?: string | null;
  strength?: string | null;
  dosageForm?: string | null;
}): string {
  const label = parts.brandName ?? parts.genericName ?? "Medication";
  const strength = parts.strength ? ` ${parts.strength}` : "";
  const form = parts.dosageForm ? ` — ${parts.dosageForm}` : "";
  return `${label}${strength}${form}`.trim();
}
