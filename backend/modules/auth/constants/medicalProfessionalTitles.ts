/** Stored slug values for auth.users.professional_title */
export const MEDICAL_PROFESSIONAL_TITLE_VALUES = [
  "dr",
  "doctor",
  "prof",
  "professor",
  "prof_dr",
  "pr",
] as const;

export type MedicalProfessionalTitleSlug =
  typeof MEDICAL_PROFESSIONAL_TITLE_VALUES[number];

const LABELS: Record<MedicalProfessionalTitleSlug, string> = {
  dr: "Dr.",
  doctor: "Doctor",
  prof: "Prof.",
  professor: "Professor",
  prof_dr: "Prof. Dr.",
  pr: "Pr.",
};

export function isMedicalProfessionalTitleSlug(
  value: unknown,
): value is MedicalProfessionalTitleSlug {
  return typeof value === "string" &&
    (MEDICAL_PROFESSIONAL_TITLE_VALUES as readonly string[]).includes(value);
}

export function formatMedicalProfessionalTitle(
  slug: string | null | undefined,
): string | null {
  if (!slug) return null;
  return LABELS[slug as MedicalProfessionalTitleSlug] ?? null;
}
