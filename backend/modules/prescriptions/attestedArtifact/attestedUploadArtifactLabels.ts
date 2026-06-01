import type {
  AttestedUploadContentSource,
  AttestedUploadProfessionalIdType,
} from "../types/attestedUploadArtifact.types.ts";

export function attestedUploadProfessionalIdLabel(
  type: AttestedUploadProfessionalIdType | null,
): string {
  switch (type) {
    case "RPPS":
      return "RPPS";
    case "LU_PROFESSIONAL_ID":
      return "Professional ID (LU)";
    case "OTHER":
      return "Professional ID";
    default:
      return "Professional ID";
  }
}

export function attestedUploadContentSourceLabel(
  source: AttestedUploadContentSource,
): string {
  switch (source) {
    case "linked_e_prescription":
      return "Linked signed e-prescription";
    case "ocr_hints_only":
      return "Prescriber details from scan (no structured medications)";
    case "attestation_metadata_only":
      return "Doctor attestation only";
    default:
      return source;
  }
}

export function attestedUploadSigningLevelLabel(level: string): string {
  switch (level) {
    case "email_confirmation":
      return "Email confirmation";
    case "qualified_sandbox":
      return "Qualified signature (sandbox)";
    case "qualified_production":
      return "Qualified signature";
    default:
      return level.replace(/_/g, " ");
  }
}

export function attestedUploadContentSourceDisclaimer(
  source: AttestedUploadContentSource,
): string {
  if (source === "linked_e_prescription") {
    return "Medication lines below come from the linked signed e-prescription, not from automatic scan reading.";
  }
  return "This summary does not include medication lines inferred from the scan. Use the original upload and professional judgment.";
}
