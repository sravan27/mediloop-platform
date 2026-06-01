import {
  createGoogleDocumentAiClient,
  type GoogleDocumentAiClient,
} from "../googleDocumentAi/googleDocumentAiClient.ts";
import {
  fetchPrescriptionDocumentBytes,
  isImageMimeType,
  isPdfMimeType,
} from "../prescriptionOcrDocumentFetch.ts";
import {
  extractPrescriptionOcrFromText,
  type PrescriptionOcrExtraction,
} from "../prescriptionOcrExtraction.ts";
import type {
  PrescriptionOcrExtractInput,
  PrescriptionOcrProvider,
} from "../types/prescriptionOcrProvider.types.ts";

function emptyExtraction(): PrescriptionOcrExtraction {
  return {
    rawText: null,
    extractedDoctorName: null,
    extractedDoctorEmail: null,
    extractedRpps: null,
    extractedPatientName: null,
    confidence: null,
  };
}

export async function extractGoogleDocumentAiPrescriptionOcrFromBytes(
  input: PrescriptionOcrExtractInput,
  bytes: Uint8Array,
  client: GoogleDocumentAiClient,
): Promise<PrescriptionOcrExtraction> {
  if (!isImageMimeType(input.mimeType) && !isPdfMimeType(input.mimeType)) {
    return extractPrescriptionOcrFromText(new TextDecoder().decode(bytes));
  }

  const documentAi = await client.processDocument(bytes, input.mimeType);
  if (!documentAi.text) return emptyExtraction();

  const extraction = extractPrescriptionOcrFromText(documentAi.text);
  return {
    ...extraction,
    confidence: {
      ...(extraction.confidence ?? {}),
      documentAi: documentAi.confidence ?? 0.65,
      handwritingFallback: 1,
    },
  };
}

export async function extractGoogleDocumentAiPrescriptionOcr(
  input: PrescriptionOcrExtractInput,
  client: GoogleDocumentAiClient = createGoogleDocumentAiClient(),
): Promise<PrescriptionOcrExtraction> {
  const bytes = await fetchPrescriptionDocumentBytes(input.storageKey);
  if (!bytes?.length) return emptyExtraction();
  return extractGoogleDocumentAiPrescriptionOcrFromBytes(input, bytes, client);
}

export const googleDocumentAiPrescriptionOcrProvider: PrescriptionOcrProvider = {
  id: "google_document_ai",
  label: "Google Document AI (handwriting)",

  async extract(input: PrescriptionOcrExtractInput): Promise<PrescriptionOcrExtraction> {
    return extractGoogleDocumentAiPrescriptionOcr(input);
  },
};
