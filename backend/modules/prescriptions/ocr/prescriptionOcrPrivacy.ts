import { sanitizeOcrDbText } from "./prescriptionOcrExtraction.ts";

/**
 * Controls whether full OCR raw text is persisted in prescription_ocr_results.
 * Defaults to true for backward compatibility.
 */
export function shouldStorePrescriptionOcrRawText(): boolean {
  const raw = (Deno.env.get("PRESCRIPTION_OCR_STORE_RAW_TEXT") ?? "")
    .trim()
    .toLowerCase();
  if (raw === "") return true;
  return raw === "1" || raw === "true" || raw === "yes";
}

/**
 * Sanitizes and conditionally persists raw OCR text according to env policy.
 */
export function rawOcrTextForStorage(
  rawText: string | null | undefined,
): string | null {
  if (!shouldStorePrescriptionOcrRawText()) return null;
  return sanitizeOcrDbText(rawText);
}
