export const MEDICAL_PROFESSIONAL_TITLE_OPTIONS = [
  { value: "", label: "No title" },
  { value: "dr", label: "Dr." },
  { value: "doctor", label: "Doctor" },
  { value: "prof", label: "Prof." },
  { value: "professor", label: "Professor" },
  { value: "prof_dr", label: "Prof. Dr." },
  { value: "pr", label: "Pr." },
] as const;

export function formatMedicalProfessionalTitle(
  slug: string | null | undefined,
): string | null {
  if (!slug) return null;
  const match = MEDICAL_PROFESSIONAL_TITLE_OPTIONS.find((o) => o.value === slug);
  return match && match.value ? match.label : null;
}

export function formatPrescriberReference(input: {
  displayName?: string | null;
  professionalTitle?: string | null;
}): string | null {
  const name = input.displayName?.trim();
  const title = formatMedicalProfessionalTitle(input.professionalTitle);
  if (title && name) return `${title} ${name}`;
  if (name) return name;
  return null;
}

export function isMedicalStaffRole(role: string | null | undefined): boolean {
  if (!role) return false;
  const r = role.toLowerCase();
  return r === "doctor" ||
    r === "cabinet_owner" ||
    r === "doctor_owner" ||
    r === "pharmacist" ||
    r === "pharmacy_owner";
}
