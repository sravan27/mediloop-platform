import type { PrescriptionDocumentVerificationMetadata } from "@/services/prescriptionsApi";

export function prescriptionBarcodesEnabled(): boolean {
  const raw = import.meta.env.VITE_MEDILOOP_PRESCRIPTION_BARCODES_ENABLED;
  if (raw == null || String(raw).trim() === "") return true;
  return String(raw).toLowerCase() === "true" || String(raw) === "1";
}

export function professionalIdLabel(
  type: PrescriptionDocumentVerificationMetadata["doctorProfessionalIdType"],
): string {
  switch (type) {
    case "RPPS":
      return "RPPS";
    case "ADELI":
      return "ADELI";
    case "LU_PROFESSIONAL_ID":
      return "Professional ID (LU)";
    default:
      return "Professional ID";
  }
}
