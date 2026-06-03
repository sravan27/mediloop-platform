import type { ApiPrescriptionOcrResult } from "@/services/prescriptionDocumentsApi";

/** Mirrors backend default `PRESCRIPTION_OCR_MIN_CONFIDENCE`. */
export const PRESCRIPTION_OCR_MIN_CONFIDENCE = 0.55;

export function ocrHasPrescriberHints(
  result: ApiPrescriptionOcrResult | null,
): boolean {
  return Boolean(
    result?.extractedDoctorEmail ||
      result?.extractedDoctorName ||
      result?.extractedRpps,
  );
}

function readConfidenceNumber(
  confidence: Record<string, unknown> | null | undefined,
  key: string,
): number | null {
  const value = confidence?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function ocrConfidenceScores(
  confidence: Record<string, unknown> | null | undefined,
): number[] {
  if (!confidence) return [];
  return Object.values(confidence).filter(
    (value): value is number => typeof value === "number" && Number.isFinite(value),
  );
}

export function ocrLowestConfidenceScore(
  confidence: Record<string, unknown> | null | undefined,
): number | null {
  const scores = ocrConfidenceScores(confidence);
  if (scores.length === 0) return null;
  return Math.min(...scores);
}

export function ocrNeedsEmailVerification(
  result: ApiPrescriptionOcrResult | null,
): boolean {
  if (!result?.extractedDoctorEmail) return false;

  const documentText = readConfidenceNumber(result.confidence, "documentText");
  const documentAi = readConfidenceNumber(result.confidence, "documentAi");
  const doctorEmail = readConfidenceNumber(result.confidence, "doctorEmail");
  const handwritingFallback = readConfidenceNumber(
    result.confidence,
    "handwritingFallback",
  );

  if (documentText != null && documentText < PRESCRIPTION_OCR_MIN_CONFIDENCE) {
    return true;
  }
  if (documentAi != null && documentAi < PRESCRIPTION_OCR_MIN_CONFIDENCE) {
    return true;
  }
  if (doctorEmail != null && doctorEmail < PRESCRIPTION_OCR_MIN_CONFIDENCE) {
    return true;
  }
  if (handwritingFallback === 1) {
    const lowest = ocrLowestConfidenceScore(result.confidence);
    if (lowest != null && lowest < PRESCRIPTION_OCR_MIN_CONFIDENCE) {
      return true;
    }
  }

  return false;
}

export type OcrConfidenceLevel = "high" | "medium" | "low";

export function ocrConfidenceLevel(
  result: ApiPrescriptionOcrResult | null,
): OcrConfidenceLevel | null {
  if (!ocrHasPrescriberHints(result)) return null;

  const lowest = ocrLowestConfidenceScore(result?.confidence);
  if (lowest == null) return null;
  if (lowest >= 0.75) return "high";
  if (lowest >= PRESCRIPTION_OCR_MIN_CONFIDENCE) return "medium";
  return "low";
}

export function ocrConfidenceBadgeLabel(
  level: OcrConfidenceLevel,
): string {
  switch (level) {
    case "high":
      return "High confidence — verify details below";
    case "medium":
      return "Medium confidence — please verify this email";
    case "low":
      return "Low confidence — confirm prescriber email carefully";
  }
}

export const OCR_FAILED_USER_MESSAGE =
  "We could not finish reading this scan because of a technical issue. Your original file is still stored safely — enter the prescriber's email below or continue without doctor attestation.";

/** Never render raw provider / infrastructure errors in the UI. */
export function ocrErrorMessageForDisplay(
  errorMessage: string | null | undefined,
): string | null {
  if (!errorMessage?.trim()) return null;
  const trimmed = errorMessage.trim();
  if (trimmed === "patient_opted_out_third_party_ocr") {
    return "Automatic reading was skipped based on your privacy settings.";
  }
  // Legacy rows may still contain provider payloads — hide them.
  if (
    trimmed.includes("Google Vision") ||
    trimmed.includes("googleapis.com") ||
    trimmed.includes("PERMISSION_DENIED") ||
    trimmed.includes("BILLING_DISABLED") ||
    trimmed.startsWith("{")
  ) {
    return null;
  }
  return trimmed.length <= 120 ? trimmed : null;
}

export const OCR_REUPLOAD_TIPS = [
  "Retake the photo in good, even light.",
  "Place the prescription flat on a contrasting surface.",
  "Keep the full page in frame and avoid blur.",
] as const;
