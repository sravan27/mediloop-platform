/* @vitest-environment node */
import { describe, expect, it } from "vitest";

import {
  ocrConfidenceBadgeLabel,
  ocrConfidenceLevel,
  ocrErrorMessageForDisplay,
  ocrHasPrescriberHints,
  ocrNeedsEmailVerification,
  PRESCRIPTION_OCR_MIN_CONFIDENCE,
} from "./prescriptionOcrDisplay";
import type { ApiPrescriptionOcrResult } from "@/services/prescriptionDocumentsApi";

function ocrResult(
  partial: Partial<ApiPrescriptionOcrResult>,
): ApiPrescriptionOcrResult {
  return {
    id: "ocr-1",
    provider: "google_vision",
    status: "COMPLETED",
    extractedDoctorName: null,
    extractedDoctorEmail: null,
    extractedRpps: null,
    extractedPatientName: null,
    confidence: null,
    errorMessage: null,
    processedAt: "2026-06-01T12:00:00.000Z",
    createdAt: "2026-06-01T12:00:00.000Z",
    ...partial,
  };
}

describe("prescriptionOcrDisplay", () => {
  it("detects prescriber hints from OCR result", () => {
    expect(ocrHasPrescriberHints(null)).toBe(false);
    expect(
      ocrHasPrescriberHints(
        ocrResult({ extractedDoctorEmail: "dr@clinic.fr" }),
      ),
    ).toBe(true);
  });

  it("flags low document confidence for email verification", () => {
    expect(
      ocrNeedsEmailVerification(
        ocrResult({
          extractedDoctorEmail: "dr@clinic.fr",
          confidence: { documentText: 0.42, doctorEmail: 0.6 },
        }),
      ),
    ).toBe(true);
  });

  it("does not flag mock-style heuristic confidence above threshold", () => {
    expect(
      ocrNeedsEmailVerification(
        ocrResult({
          extractedDoctorEmail: "dr@clinic.fr",
          confidence: { doctorEmail: 0.6, doctorName: 0.4 },
        }),
      ),
    ).toBe(false);
  });

  it("maps confidence scores to badge levels", () => {
    expect(
      ocrConfidenceLevel(
        ocrResult({
          extractedDoctorEmail: "dr@clinic.fr",
          confidence: { documentText: 0.8 },
        }),
      ),
    ).toBe("high");

    expect(
      ocrConfidenceLevel(
        ocrResult({
          extractedDoctorEmail: "dr@clinic.fr",
          confidence: { documentText: PRESCRIPTION_OCR_MIN_CONFIDENCE },
        }),
      ),
    ).toBe("medium");

    expect(
      ocrConfidenceLevel(
        ocrResult({
          extractedDoctorEmail: "dr@clinic.fr",
          confidence: { documentText: 0.4 },
        }),
      ),
    ).toBe("low");
  });

  it("returns verification badge copy for low confidence", () => {
    expect(ocrConfidenceBadgeLabel("low")).toMatch(/confirm prescriber email/i);
  });

  it("hides raw Google Vision provider errors from the UI", () => {
    expect(
      ocrErrorMessageForDisplay(
        'Google Vision API failed (403): { "error": { "code": 403 } }',
      ),
    ).toBeNull();
  });
});
