import type { PrescriptionOcrExtraction } from "../prescriptionOcrExtraction.ts";

/** Configured OCR providers for patient-uploaded prescription documents. */
export type PrescriptionOcrProviderId =
  | "mock"
  | "google_vision"
  | "google_document_ai";

export type PrescriptionOcrExtractInput = {
  storageKey: string;
  mimeType: string;
  /** BCP-47 locale hint for OCR models; default `fr` when omitted. */
  locale?: string;
};

export type PrescriptionOcrProvider = {
  readonly id: PrescriptionOcrProviderId;
  readonly label: string;
  extract(input: PrescriptionOcrExtractInput): Promise<PrescriptionOcrExtraction>;
};

export function parsePrescriptionOcrProviderId(
  value: string | null | undefined,
): PrescriptionOcrProviderId {
  const normalized = (value ?? "").trim().toLowerCase();
  switch (normalized) {
    case "google_vision":
    case "google-vision":
      return "google_vision";
    case "google_document_ai":
    case "google-document-ai":
    case "document_ai":
      return "google_document_ai";
    case "mock":
    default:
      return "mock";
  }
}

export function getConfiguredPrescriptionOcrProviderId(): PrescriptionOcrProviderId {
  return parsePrescriptionOcrProviderId(
    Deno.env.get("PRESCRIPTION_OCR_PROVIDER"),
  );
}
