import {
  createGoogleVisionOcrClient,
  type GoogleVisionOcrClient,
} from "../googleVision/googleVisionOcrClient.ts";
import {
  createGoogleDocumentAiClient,
  type GoogleDocumentAiClient,
} from "../googleDocumentAi/googleDocumentAiClient.ts";
import {
  bytesToUtf8Text,
  fetchPrescriptionDocumentBytes,
  isImageMimeType,
  isPdfMimeType,
} from "../prescriptionOcrDocumentFetch.ts";
import {
  extractPrescriptionOcrFromText,
  type PrescriptionOcrExtraction,
} from "../prescriptionOcrExtraction.ts";
import {
  mergeDocumentAiExtraction,
  shouldRunPrescriptionOcrHandwritingFallback,
} from "../prescriptionOcrHandwritingFallback.ts";
import type {
  PrescriptionOcrExtractInput,
  PrescriptionOcrProvider,
} from "../types/prescriptionOcrProvider.types.ts";

const MIN_CONFIDENCE = Number(
  Deno.env.get("PRESCRIPTION_OCR_MIN_CONFIDENCE") || "0.55",
);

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

function mergeVisionConfidence(
  extraction: PrescriptionOcrExtraction,
  visionConfidence: number | null,
  featureType: string,
): PrescriptionOcrExtraction {
  return {
    ...extraction,
    confidence: {
      ...(extraction.confidence ?? {}),
      documentText: visionConfidence ?? 0,
      visionFeature: featureType === "DOCUMENT_TEXT_DETECTION" ? 1 : 0.8,
    },
  };
}

async function detectPrintedText(
  bytes: Uint8Array,
  client: GoogleVisionOcrClient,
): Promise<{ text: string; confidence: number | null; featureType: string }> {
  const documentPass = await client.detectText(bytes, "DOCUMENT_TEXT_DETECTION");
  if (documentPass.text) {
    return documentPass;
  }

  return await client.detectText(bytes, "TEXT_DETECTION");
}

async function maybeApplyHandwritingFallback(
  input: PrescriptionOcrExtractInput,
  bytes: Uint8Array,
  primary: PrescriptionOcrExtraction,
  visionConfidence: number | null,
  visionText: string,
  documentAiClient?: GoogleDocumentAiClient,
): Promise<PrescriptionOcrExtraction> {
  if (
    !shouldRunPrescriptionOcrHandwritingFallback(
      primary,
      visionConfidence,
      visionText,
      MIN_CONFIDENCE,
    )
  ) {
    return primary;
  }

  try {
    const client = documentAiClient ?? createGoogleDocumentAiClient();
    const documentAi = await client.processDocument(bytes, input.mimeType);
    if (!documentAi.text) return primary;

    const documentAiExtraction = extractPrescriptionOcrFromText(documentAi.text);
    return mergeDocumentAiExtraction(primary, documentAiExtraction, documentAi.confidence);
  } catch (err) {
    console.warn("[googleVisionOcr] handwriting fallback failed:", err);
    return {
      ...primary,
      confidence: {
        ...(primary.confidence ?? {}),
        handwritingFallbackFailed: 1,
      },
    };
  }
}

export async function extractGoogleVisionPrescriptionOcrFromBytes(
  input: PrescriptionOcrExtractInput,
  bytes: Uint8Array,
  client: GoogleVisionOcrClient,
  documentAiClient?: GoogleDocumentAiClient,
): Promise<PrescriptionOcrExtraction> {
  if (isPdfMimeType(input.mimeType)) {
    const embeddedText = bytesToUtf8Text(bytes);
    const embedded = extractPrescriptionOcrFromText(embeddedText);
    if (embedded.extractedDoctorEmail || embedded.extractedDoctorName) {
      return {
        ...embedded,
        confidence: {
          ...(embedded.confidence ?? {}),
          documentText: 0.7,
          embeddedText: 1,
        },
      };
    }
    return emptyExtraction();
  }

  if (!isImageMimeType(input.mimeType)) {
    return extractPrescriptionOcrFromText(bytesToUtf8Text(bytes));
  }

  const vision = await detectPrintedText(bytes, client);
  if (!vision.text) {
    return maybeApplyHandwritingFallback(
      input,
      bytes,
      emptyExtraction(),
      null,
      "",
      documentAiClient,
    );
  }

  const extraction = extractPrescriptionOcrFromText(vision.text);
  const merged = mergeVisionConfidence(extraction, vision.confidence, vision.featureType);

  if (
    vision.confidence != null &&
    vision.confidence < MIN_CONFIDENCE &&
    !merged.extractedDoctorEmail
  ) {
    const belowThreshold = {
      ...merged,
      confidence: {
        ...(merged.confidence ?? {}),
        belowThreshold: 1,
      },
    };
    return maybeApplyHandwritingFallback(
      input,
      bytes,
      belowThreshold,
      vision.confidence,
      vision.text,
      documentAiClient,
    );
  }

  return maybeApplyHandwritingFallback(
    input,
    bytes,
    merged,
    vision.confidence,
    vision.text,
    documentAiClient,
  );
}

export async function extractGoogleVisionPrescriptionOcr(
  input: PrescriptionOcrExtractInput,
  client: GoogleVisionOcrClient = createGoogleVisionOcrClient(),
  documentAiClient?: GoogleDocumentAiClient,
): Promise<PrescriptionOcrExtraction> {
  const bytes = await fetchPrescriptionDocumentBytes(input.storageKey);
  if (!bytes?.length) return emptyExtraction();
  return extractGoogleVisionPrescriptionOcrFromBytes(
    input,
    bytes,
    client,
    documentAiClient,
  );
}

export const googleVisionPrescriptionOcrProvider: PrescriptionOcrProvider = {
  id: "google_vision",
  label: "Google Cloud Vision (printed text)",

  async extract(input: PrescriptionOcrExtractInput): Promise<PrescriptionOcrExtraction> {
    return extractGoogleVisionPrescriptionOcr(input);
  },
};
