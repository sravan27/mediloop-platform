import {
  extractPrescriptionOcrFromText,
  type PrescriptionOcrExtraction,
} from "../prescriptionOcrExtraction.ts";
import {
  bytesToUtf8Text,
  fetchPrescriptionDocumentBytes,
  isImageMimeType,
} from "../prescriptionOcrDocumentFetch.ts";
import type {
  PrescriptionOcrExtractInput,
  PrescriptionOcrProvider,
} from "../types/prescriptionOcrProvider.types.ts";

const MOCK_DELAY_MS = Number(
  Deno.env.get("PRESCRIPTION_OCR_MOCK_DELAY_MS") || "800",
);

async function runMockExtraction(
  input: PrescriptionOcrExtractInput,
): Promise<PrescriptionOcrExtraction> {
  const mockEmail = (Deno.env.get("PRESCRIPTION_OCR_MOCK_EMAIL") || "").trim();
  const mockName = (Deno.env.get("PRESCRIPTION_OCR_MOCK_NAME") || "").trim();

  if (mockEmail || mockName) {
    return {
      rawText: null,
      extractedDoctorName: mockName || null,
      extractedDoctorEmail: mockEmail.toLowerCase() || null,
      extractedRpps: null,
      extractedPatientName: null,
      confidence: {
        doctorEmail: mockEmail ? 1 : 0,
        doctorName: mockName ? 1 : 0,
      },
    };
  }

  // Photo scans are binary — mock OCR cannot read pixels; do not UTF-8-decode.
  if (isImageMimeType(input.mimeType)) {
    return {
      rawText: null,
      extractedDoctorName: null,
      extractedDoctorEmail: null,
      extractedRpps: null,
      extractedPatientName: null,
      confidence: null,
    };
  }

  const bytes = await fetchPrescriptionDocumentBytes(input.storageKey);
  if (!bytes?.length) {
    return {
      rawText: null,
      extractedDoctorName: null,
      extractedDoctorEmail: null,
      extractedRpps: null,
      extractedPatientName: null,
      confidence: null,
    };
  }

  const text = bytesToUtf8Text(bytes);
  return extractPrescriptionOcrFromText(text);
}

export const mockPrescriptionOcrProvider: PrescriptionOcrProvider = {
  id: "mock",
  label: "Mock OCR (dev / tests)",

  async extract(input: PrescriptionOcrExtractInput): Promise<PrescriptionOcrExtraction> {
    if (MOCK_DELAY_MS > 0) {
      await new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
    }
    return runMockExtraction(input);
  },
};

/** @deprecated Prefer `mockPrescriptionOcrProvider.extract`. */
export async function runMockPrescriptionOcr(
  input: PrescriptionOcrExtractInput,
): Promise<PrescriptionOcrExtraction> {
  return mockPrescriptionOcrProvider.extract(input);
}
