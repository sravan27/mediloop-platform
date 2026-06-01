import { PrescriptionOcrStatus } from "../types/prescriptionTrust.types.ts";

export type OcrDiagnosisInput = {
  ocrStatus: string;
  extractedDoctorEmail?: string | null;
  extractedDoctorName?: string | null;
  extractedRpps?: string | null;
  errorMessage?: string | null;
};

export type OcrDiagnosis = {
  code:
    | "FAILED"
    | "IN_PROGRESS"
    | "COMPLETED_EMPTY"
    | "COMPLETED_WITH_EXTRACTION"
    | "SKIPPED"
    | "UNKNOWN";
  summary: string;
  recommendedActions: string[];
};

export function diagnoseOcrOutcome(input: OcrDiagnosisInput): OcrDiagnosis {
  const status = String(input.ocrStatus || "").toUpperCase();
  const hasHints = Boolean(
    input.extractedDoctorEmail || input.extractedDoctorName || input.extractedRpps,
  );

  if (status === PrescriptionOcrStatus.FAILED) {
    return {
      code: "FAILED",
      summary: "OCR failed due to a technical issue.",
      recommendedActions: [
        "Review OCR error_message and trust events.",
        "Confirm migration_124 is applied on the active database.",
        "Allow patient manual doctor email entry to continue flow.",
      ],
    };
  }

  if (
    status === PrescriptionOcrStatus.PENDING ||
    status === PrescriptionOcrStatus.PROCESSING
  ) {
    return {
      code: "IN_PROGRESS",
      summary: "OCR is still processing.",
      recommendedActions: [
        "Wait for processing to complete and retry detail fetch.",
        "If stuck, restart backend worker/runtime and inspect logs.",
      ],
    };
  }

  if (status === PrescriptionOcrStatus.SKIPPED) {
    return {
      code: "SKIPPED",
      summary: "OCR was skipped for this upload.",
      recommendedActions: [
        "Check provider env settings and feature flags.",
        "Use manual doctor email flow if attestation is needed.",
      ],
    };
  }

  if (status === PrescriptionOcrStatus.COMPLETED && !hasHints) {
    return {
      code: "COMPLETED_EMPTY",
      summary: "OCR completed but no prescriber hints were extracted.",
      recommendedActions: [
        "This is expected for low-quality, handwritten, or water-damaged scans.",
        "Ask patient to re-upload with better lighting or focus.",
        "Continue with manual doctor email entry.",
      ],
    };
  }

  if (status === PrescriptionOcrStatus.COMPLETED) {
    return {
      code: "COMPLETED_WITH_EXTRACTION",
      summary: "OCR completed with prescriber hints.",
      recommendedActions: [
        "Review extracted email/name/RPPS before confirming.",
        "Proceed with doctor email confirmation and attestation request.",
      ],
    };
  }

  return {
    code: "UNKNOWN",
    summary: `Unknown OCR status (${status || "empty"}).`,
    recommendedActions: [
      "Inspect prescription_documents.ocr_status value for schema drift.",
      "Verify OCR provider configuration and recent deployment changes.",
    ],
  };
}
