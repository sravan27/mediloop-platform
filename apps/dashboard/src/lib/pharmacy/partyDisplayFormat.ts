import { formatPrescriberReference } from "@/lib/medicalProfessionalTitles";

/** Patient label for pharmacy operational screens — prefer full name over UUID tail. */
export function formatPharmacyPatientReference(
  patientId: string | null | undefined,
  displayName?: string | null,
): string {
  const name = displayName?.trim();
  if (name) return name;
  if (!patientId) return "Patient name unavailable";
  const tail = patientId.replace(/-/g, "").slice(-8).toUpperCase();
  return `Patient ····${tail}`;
}

export { formatPrescriberReference };
