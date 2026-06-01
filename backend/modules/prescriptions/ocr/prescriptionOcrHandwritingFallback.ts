import type { PrescriptionOcrExtraction } from "./prescriptionOcrExtraction.ts";
import {
  isDocumentAiConfigured,
  isPrescriptionOcrHandwritingFallbackEnabled,
} from "./googleDocumentAi/googleDocumentAiConfig.ts";

export function shouldRunPrescriptionOcrHandwritingFallback(
  extraction: PrescriptionOcrExtraction,
  visionConfidence: number | null,
  visionText: string,
  minConfidence: number,
): boolean {
  if (!isPrescriptionOcrHandwritingFallbackEnabled()) return false;
  if (!isDocumentAiConfigured()) return false;
  if (extraction.extractedDoctorEmail || extraction.extractedRpps) return false;

  if (!visionText.trim()) return true;
  if (visionConfidence != null && visionConfidence < minConfidence) return true;
  if (!extraction.extractedDoctorEmail && !extraction.extractedRpps) return true;

  return false;
}

export function mergeDocumentAiExtraction(
  primary: PrescriptionOcrExtraction,
  documentAiExtraction: PrescriptionOcrExtraction,
  documentAiConfidence: number | null,
): PrescriptionOcrExtraction {
  const merged: PrescriptionOcrExtraction = {
    rawText: documentAiExtraction.rawText ?? primary.rawText,
    extractedDoctorName: documentAiExtraction.extractedDoctorName ??
      primary.extractedDoctorName,
    extractedDoctorEmail: documentAiExtraction.extractedDoctorEmail ??
      primary.extractedDoctorEmail,
    extractedRpps: documentAiExtraction.extractedRpps ?? primary.extractedRpps,
    extractedPatientName: documentAiExtraction.extractedPatientName ??
      primary.extractedPatientName,
    confidence: {
      ...(primary.confidence ?? {}),
      ...(documentAiExtraction.confidence ?? {}),
      handwritingFallback: 1,
      documentAi: documentAiConfidence ?? documentAiExtraction.confidence?.documentAi ?? 0,
    },
  };

  return merged;
}
